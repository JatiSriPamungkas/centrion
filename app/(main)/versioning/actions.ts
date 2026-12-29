"use server";

import { revalidatePath } from "next/cache";
import {
  getActiveProjectContext,
  requireProjectMembership,
  requireSessionUser,
} from "@/lib/auth";
import { isUuid } from "@/lib/document-helpers";
import type { DiffScope } from "@/lib/markdown-diff";
import { prisma } from "@/lib/prisma";
import {
  compareSsotVersions,
  getRequirementHistory,
  syncApiEndpointsAndEnvsFromTdCatalog,
  syncBusinessRulesFromFdCatalog,
} from "@/lib/ssot-service";
import { getOrComputeDocumentComparison } from "@/lib/version-compare";
import type { ComputedDiffRow, DiffSummaryCounts } from "@/lib/version-diff";
import type {
  DocumentKind,
  SsotBucket,
  SsotRequirementStatus,
  SsotRevisionHistoryItem,
} from "@/types/centrion";

type CompareVersionsResponse =
  | {
      ok: true;
      items: ComputedDiffRow[];
      counts: DiffSummaryCounts;
      mode: "ssot" | "markdown";
    }
  | { ok: false; error: string };

type HistoryResponse =
  | { ok: true; history: SsotRevisionHistoryItem[] }
  | { ok: false; error: string };

type StatusResponse =
  | { ok: true; requirementId: string; status: SsotRequirementStatus }
  | { ok: false; error: string };

export async function compareDocumentVersionsAction(input: {
  kind: DocumentKind;
  sourceDocId: string;
  targetDocId: string;
  scope?: DiffScope;
  bucketFilter?: "ALL" | SsotBucket;
  forceRefresh?: boolean;
}): Promise<CompareVersionsResponse> {
  const user = await requireSessionUser();

  if (input.kind !== "FD" && input.kind !== "TD") {
    return { ok: false, error: "Tipe dokumen tidak valid." };
  }
  if (!isUuid(input.sourceDocId) || !isUuid(input.targetDocId)) {
    return { ok: false, error: "ID versi dokumen tidak valid." };
  }
  const scope: DiffScope | undefined =
    input.scope === "business_requirement" || input.scope === "all"
      ? input.scope
      : undefined;

  try {
    const { project } = await getActiveProjectContext(user);
    const hasMergedCatalog =
      (await prisma.ssotRequirementRevision.count({
        where: { projectId: project.id, kind: input.kind },
      })) > 0;

    if (hasMergedCatalog) {
      const ssotDiff = await compareSsotVersions({
        projectId: project.id,
        kind: input.kind,
        sourceDocId: input.sourceDocId,
        targetDocId: input.targetDocId,
        bucketFilter: input.bucketFilter ?? "ALL",
      });
      return { ok: true, ...ssotDiff };
    }

    const result = await getOrComputeDocumentComparison({
      projectId: project.id,
      kind: input.kind,
      sourceDocId: input.sourceDocId,
      targetDocId: input.targetDocId,
      scope,
      forceRefresh: input.forceRefresh,
    });

    return {
      ok: true,
      items: result.items,
      counts: result.counts,
      mode: "markdown",
    };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Gagal membandingkan versi dokumen.",
    };
  }
}

export async function getRequirementHistoryAction(input: {
  requirementId: string;
}): Promise<HistoryResponse> {
  const user = await requireSessionUser();
  if (!isUuid(input.requirementId)) {
    return { ok: false, error: "ID requirement tidak valid." };
  }

  try {
    const { project } = await getActiveProjectContext(user);
    const history = await getRequirementHistory({
      projectId: project.id,
      requirementId: input.requirementId,
    });
    return { ok: true, history };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error
          ? error.message
          : "Gagal memuat riwayat requirement.",
    };
  }
}

export async function setRequirementStatusAction(input: {
  requirementId: string;
  status: SsotRequirementStatus;
}): Promise<StatusResponse> {
  const user = await requireSessionUser();
  if (!isUuid(input.requirementId)) {
    return { ok: false, error: "ID requirement tidak valid." };
  }
  if (input.status !== "ACTIVE" && input.status !== "DEPRECATED") {
    return { ok: false, error: "Status requirement tidak valid." };
  }

  try {
    const existing = await prisma.ssotRequirement.findUnique({
      where: { id: input.requirementId },
      select: { id: true, projectId: true, kind: true },
    });
    if (!existing) {
      return { ok: false, error: "Requirement tidak ditemukan." };
    }

    await requireProjectMembership(
      user,
      existing.projectId,
      "document:approve"
    );

    await prisma.ssotRequirement.update({
      where: { id: existing.id },
      data: { status: input.status },
    });

    if (existing.kind === "FD") {
      await syncBusinessRulesFromFdCatalog(existing.projectId);
    } else {
      await syncApiEndpointsAndEnvsFromTdCatalog(existing.projectId);
    }

    revalidatePath("/versioning/fd");
    revalidatePath("/versioning/td");
    revalidatePath("/dashboard");
    return { ok: true, requirementId: existing.id, status: input.status };
  } catch (error) {
    return {
      ok: false,
      error:
        error instanceof Error && error.message.startsWith("Forbidden:")
          ? "Role Anda tidak memiliki izin untuk mengubah status requirement."
          : "Gagal mengubah status requirement.",
    };
  }
}
