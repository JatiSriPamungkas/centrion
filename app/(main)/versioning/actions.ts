"use server";

import { getActiveProjectContext, requireSessionUser } from "@/lib/auth";
import { isUuid } from "@/lib/document-helpers";
import type { DiffScope } from "@/lib/markdown-diff";
import {
  getOrComputeDocumentComparison,
  type DiffPairResult,
} from "@/lib/version-compare";
import type { DocumentKind } from "@/types/centrion";

type CompareVersionsResponse =
  | ({ ok: true } & DiffPairResult)
  | { ok: false; error: string };

export async function compareDocumentVersionsAction(input: {
  kind: DocumentKind;
  sourceDocId: string;
  targetDocId: string;
  scope?: DiffScope;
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
    const result = await getOrComputeDocumentComparison({
      projectId: project.id,
      kind: input.kind,
      sourceDocId: input.sourceDocId,
      targetDocId: input.targetDocId,
      scope,
      forceRefresh: input.forceRefresh,
    });

    return { ok: true, ...result };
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
