"use server";

import { revalidatePath } from "next/cache";
import { requireProjectMembership, requireSessionUser } from "@/lib/auth";
import { isUuid, mapDocumentRowToItem } from "@/lib/document-helpers";
import { prisma } from "@/lib/prisma";
import {
  commitDocumentMerge,
  previewDocumentMerge,
  rebuildMaterializedRequirements,
  syncApiEndpointsAndEnvsFromTdCatalog,
  syncBusinessRulesFromFdCatalog,
  unmergeDocument,
  type MergePreviewResult,
} from "@/lib/ssot-service";
import type {
  DocumentItem,
  DocumentKind,
  DocumentRevisionMode,
  DocumentStatus,
  MergeMappingInput,
} from "@/types/centrion";

const MAX_MARKDOWN_BYTES = 3 * 1024 * 1024; // 3 MB

type DocumentMutationResult =
  | { ok: true; document: DocumentItem }
  | { ok: false; error: string };

type DeleteDocumentResult =
  | { ok: true; deletedId: string }
  | { ok: false; error: string };

type MergePreviewResponse =
  | { ok: true; preview: MergePreviewResult }
  | { ok: false; error: string };

type CommitMergeResponse =
  | {
      ok: true;
      document: DocumentItem;
      summary: {
        addedCount: number;
        modifiedCount: number;
        skippedUnchangedCount: number;
        totalCatalogActive: number;
      };
    }
  | { ok: false; error: string };

function revalidateDocumentViews() {
  revalidatePath("/documents");
  revalidatePath("/dashboard");
  revalidatePath("/versioning/fd");
  revalidatePath("/versioning/td");
}

function getFriendlyActionError(error: unknown, fallback: string): string {
  if (error instanceof Error) {
    if (error.message.startsWith("Forbidden:")) {
      return "Role Anda tidak memiliki izin untuk aksi ini.";
    }
    return error.message;
  }
  return fallback;
}

export async function saveDocumentContentAction(input: {
  id: string;
  markdown: string;
}): Promise<DocumentMutationResult> {
  const user = await requireSessionUser();

  if (!input?.id || !isUuid(input.id)) {
    return { ok: false, error: "ID dokumen tidak valid." };
  }
  if (typeof input.markdown !== "string") {
    return { ok: false, error: "Konten Markdown tidak valid." };
  }
  if (Buffer.byteLength(input.markdown, "utf8") > MAX_MARKDOWN_BYTES) {
    return { ok: false, error: "Ukuran konten Markdown melebihi batas 3 MB." };
  }

  try {
    const existing = await prisma.document.findUnique({
      where: { id: input.id },
      select: { id: true, projectId: true },
    });
    if (!existing) {
      return { ok: false, error: "Dokumen tidak ditemukan." };
    }

    await requireProjectMembership(user, existing.projectId, "document:edit");

    const updated = await prisma.document.update({
      where: { id: existing.id },
      data: { markdownContent: input.markdown },
      include: { _count: { select: { ssotRevisions: true } } },
    });

    await prisma.documentComparison.deleteMany({
      where: {
        OR: [
          { sourceDocumentId: existing.id },
          { targetDocumentId: existing.id },
        ],
      },
    });

    revalidateDocumentViews();
    return { ok: true, document: mapDocumentRowToItem(updated) };
  } catch (error) {
    return {
      ok: false,
      error: getFriendlyActionError(error, "Gagal menyimpan perubahan dokumen."),
    };
  }
}

export async function updateDocumentMetadataAction(input: {
  id: string;
  title: string;
  versionLabel: string;
  kind: DocumentKind;
  previousDocumentId?: string | null;
}): Promise<DocumentMutationResult> {
  const user = await requireSessionUser();

  if (!input?.id || !isUuid(input.id)) {
    return { ok: false, error: "ID dokumen tidak valid." };
  }

  const title = typeof input.title === "string" ? input.title.trim() : "";
  const versionLabel =
    typeof input.versionLabel === "string" ? input.versionLabel.trim() : "";
  const kind: DocumentKind | null =
    input.kind === "FD" || input.kind === "TD" ? input.kind : null;

  if (!title || title.length > 255) {
    return { ok: false, error: "Judul dokumen wajib diisi (maks. 255 karakter)." };
  }
  if (!versionLabel || versionLabel.length > 50) {
    return { ok: false, error: "Label versi wajib diisi (maks. 50 karakter)." };
  }
  if (!kind) {
    return { ok: false, error: "Tipe dokumen harus FD atau TD." };
  }

  try {
    const existing = await prisma.document.findUnique({
      where: { id: input.id },
      select: {
        id: true,
        projectId: true,
        kind: true,
        timelineOrder: true,
        previousDocumentId: true,
      },
    });
    if (!existing) {
      return { ok: false, error: "Dokumen tidak ditemukan." };
    }

    await requireProjectMembership(user, existing.projectId, "document:edit");

    let nextParentId: string | null = existing.previousDocumentId;
    if (input.previousDocumentId !== undefined) {
      if (input.previousDocumentId === null || input.previousDocumentId === "") {
        nextParentId = null;
      } else if (!isUuid(input.previousDocumentId)) {
        return { ok: false, error: "Parent version tidak valid." };
      } else if (input.previousDocumentId === existing.id) {
        return {
          ok: false,
          error: "Dokumen tidak boleh menjadi parent dari dirinya sendiri.",
        };
      } else {
        const sameKindDocs = await prisma.document.findMany({
          where: { projectId: existing.projectId, kind },
          select: { id: true, previousDocumentId: true },
        });
        const parentMap = new Map(
          sameKindDocs.map((d) => [d.id, d.previousDocumentId])
        );
        if (!parentMap.has(input.previousDocumentId)) {
          return {
            ok: false,
            error: "Parent version tidak ditemukan untuk tipe dokumen ini.",
          };
        }
        // Prevent cycles: walk ancestors of chosen parent
        const seen = new Set<string>();
        let cursor: string | null = input.previousDocumentId;
        while (cursor) {
          if (cursor === existing.id) {
            return {
              ok: false,
              error:
                "Tidak bisa memilih turunan dokumen ini sebagai parent (akan membentuk siklus).",
            };
          }
          if (seen.has(cursor)) break;
          seen.add(cursor);
          cursor = parentMap.get(cursor) ?? null;
        }
        nextParentId = input.previousDocumentId;
      }
    } else if (existing.kind !== kind) {
      nextParentId = null;
    }

    let timelineOrder = existing.timelineOrder;
    if (existing.kind !== kind) {
      const latestInTarget = await prisma.document.findFirst({
        where: { projectId: existing.projectId, kind },
        orderBy: [{ timelineOrder: "desc" }, { createdAt: "desc" }],
        select: { timelineOrder: true },
      });
      timelineOrder = (latestInTarget?.timelineOrder ?? 0) + 1;
    }

    const updated = await prisma.document.update({
      where: { id: existing.id },
      data: {
        title,
        versionLabel,
        kind,
        timelineOrder,
        previousDocumentId: nextParentId,
      },
      include: { _count: { select: { ssotRevisions: true } } },
    });

    await prisma.documentComparison.deleteMany({
      where: {
        OR: [
          { sourceDocumentId: existing.id },
          { targetDocumentId: existing.id },
        ],
      },
    });

    if (updated._count.ssotRevisions > 0) {
      if (existing.kind === "FD") {
        await syncBusinessRulesFromFdCatalog(existing.projectId);
      } else {
        await syncApiEndpointsAndEnvsFromTdCatalog(existing.projectId);
      }
    }

    revalidateDocumentViews();
    return { ok: true, document: mapDocumentRowToItem(updated) };
  } catch (error) {
    return {
      ok: false,
      error: getFriendlyActionError(
        error,
        "Gagal memperbarui metadata dokumen."
      ),
    };
  }
}

export async function previewDocumentMergeAction(input: {
  id: string;
}): Promise<MergePreviewResponse> {
  const user = await requireSessionUser();
  if (!input?.id || !isUuid(input.id)) {
    return { ok: false, error: "ID dokumen tidak valid." };
  }

  try {
    const existing = await prisma.document.findUnique({
      where: { id: input.id },
      select: { id: true, projectId: true },
    });
    if (!existing) {
      return { ok: false, error: "Dokumen tidak ditemukan." };
    }

    await requireProjectMembership(
      user,
      existing.projectId,
      "document:approve"
    );

    const preview = await previewDocumentMerge({
      projectId: existing.projectId,
      documentId: existing.id,
    });
    return { ok: true, preview };
  } catch (error) {
    return {
      ok: false,
      error: getFriendlyActionError(error, "Gagal menyiapkan preview merge."),
    };
  }
}

export async function commitDocumentMergeAction(input: {
  id: string;
  revisionMode: DocumentRevisionMode;
  mappings: MergeMappingInput[];
}): Promise<CommitMergeResponse> {
  const user = await requireSessionUser();
  if (!input?.id || !isUuid(input.id)) {
    return { ok: false, error: "ID dokumen tidak valid." };
  }
  if (
    input.revisionMode !== "BASELINE" &&
    input.revisionMode !== "INCREMENTAL"
  ) {
    return { ok: false, error: "Mode revisi tidak valid." };
  }

  try {
    const existing = await prisma.document.findUnique({
      where: { id: input.id },
      select: { id: true, projectId: true },
    });
    if (!existing) {
      return { ok: false, error: "Dokumen tidak ditemukan." };
    }

    await requireProjectMembership(
      user,
      existing.projectId,
      "document:approve"
    );

    const safeMappings: MergeMappingInput[] = Array.isArray(input.mappings)
      ? input.mappings
          .filter(
            (m) =>
              typeof m?.candidateKey === "string" &&
              (m.targetRequirementId === null || isUuid(m.targetRequirementId))
          )
          .map((m) => ({
            candidateKey: m.candidateKey,
            targetRequirementId: m.targetRequirementId,
          }))
      : [];

    const summary = await commitDocumentMerge({
      projectId: existing.projectId,
      documentId: existing.id,
      userId: user.id,
      revisionMode: input.revisionMode,
      mappings: safeMappings,
    });

    const updated = await prisma.document.findUniqueOrThrow({
      where: { id: existing.id },
      include: { _count: { select: { ssotRevisions: true } } },
    });

    revalidateDocumentViews();
    return {
      ok: true,
      document: mapDocumentRowToItem(updated),
      summary,
    };
  } catch (error) {
    return {
      ok: false,
      error: getFriendlyActionError(
        error,
        "Gagal melakukan merge ke Living SSOT Catalog."
      ),
    };
  }
}

export async function updateDocumentStatusAction(input: {
  id: string;
  status: DocumentStatus;
}): Promise<DocumentMutationResult> {
  const user = await requireSessionUser();

  if (!input?.id || !isUuid(input.id)) {
    return { ok: false, error: "ID dokumen tidak valid." };
  }
  if (input.status !== "Ready" && input.status !== "Draft") {
    return { ok: false, error: "Status dokumen tidak valid." };
  }

  try {
    const existing = await prisma.document.findUnique({
      where: { id: input.id },
      select: { id: true, projectId: true },
    });
    if (!existing) {
      return { ok: false, error: "Dokumen tidak ditemukan." };
    }

    await requireProjectMembership(
      user,
      existing.projectId,
      "document:approve"
    );

    if (input.status === "Draft") {
      await unmergeDocument({
        projectId: existing.projectId,
        documentId: existing.id,
      });
    } else {
      await prisma.document.update({
        where: { id: existing.id },
        data: {
          status: "READY",
          approvedById: user.id,
          approvedAt: new Date(),
        },
      });
    }

    const updated = await prisma.document.findUniqueOrThrow({
      where: { id: existing.id },
      include: { _count: { select: { ssotRevisions: true } } },
    });

    revalidateDocumentViews();
    return { ok: true, document: mapDocumentRowToItem(updated) };
  } catch (error) {
    return {
      ok: false,
      error: getFriendlyActionError(
        error,
        "Gagal memperbarui status dokumen."
      ),
    };
  }
}

export async function deleteDocumentAction(input: {
  id: string;
}): Promise<DeleteDocumentResult> {
  const user = await requireSessionUser();

  if (!input?.id || !isUuid(input.id)) {
    return { ok: false, error: "ID dokumen tidak valid." };
  }

  try {
    const existing = await prisma.document.findUnique({
      where: { id: input.id },
      select: { id: true, projectId: true, kind: true },
    });
    if (!existing) {
      return { ok: false, error: "Dokumen tidak ditemukan." };
    }

    await requireProjectMembership(
      user,
      existing.projectId,
      "document:delete"
    );

    await prisma.document.delete({
      where: { id: existing.id },
    });

    await rebuildMaterializedRequirements(existing.projectId, existing.kind);
    if (existing.kind === "FD") {
      await syncBusinessRulesFromFdCatalog(existing.projectId);
    } else {
      await syncApiEndpointsAndEnvsFromTdCatalog(existing.projectId);
    }

    revalidateDocumentViews();
    return { ok: true, deletedId: existing.id };
  } catch (error) {
    return {
      ok: false,
      error: getFriendlyActionError(error, "Gagal menghapus dokumen."),
    };
  }
}
