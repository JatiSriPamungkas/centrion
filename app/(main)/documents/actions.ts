"use server";

import { revalidatePath } from "next/cache";
import { requireProjectMembership, requireSessionUser } from "@/lib/auth";
import { isUuid, mapDocumentRowToItem } from "@/lib/document-helpers";
import { prisma } from "@/lib/prisma";
import type {
  DocumentItem,
  DocumentKind,
  DocumentStatus,
} from "@/types/centrion";

const MAX_MARKDOWN_BYTES = 3 * 1024 * 1024; // 3 MB

type DocumentMutationResult =
  | { ok: true; document: DocumentItem }
  | { ok: false; error: string };

type DeleteDocumentResult =
  | { ok: true; deletedId: string }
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
      select: { id: true, projectId: true, kind: true, timelineOrder: true },
    });
    if (!existing) {
      return { ok: false, error: "Dokumen tidak ditemukan." };
    }

    await requireProjectMembership(user, existing.projectId, "document:edit");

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
      },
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
      error: getFriendlyActionError(
        error,
        "Gagal memperbarui metadata dokumen."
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

    const markReady = input.status === "Ready";
    const updated = await prisma.document.update({
      where: { id: existing.id },
      data: {
        status: markReady ? "READY" : "DRAFT",
        approvedById: markReady ? user.id : null,
        approvedAt: markReady ? new Date() : null,
      },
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
      select: { id: true, projectId: true },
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

    revalidateDocumentViews();
    return { ok: true, deletedId: existing.id };
  } catch (error) {
    return {
      ok: false,
      error: getFriendlyActionError(error, "Gagal menghapus dokumen."),
    };
  }
}
