import { computeMarkdownDiff, type DiffScope } from "@/lib/markdown-diff";
import { prisma } from "@/lib/prisma";
import type { ComputedDiffRow, DiffSummaryCounts } from "@/lib/version-diff";
import type { DiffStatus, DocumentKind } from "@/types/centrion";
import type { DiffStatus as PrismaDiffStatus } from "@/lib/generated/prisma/enums";

export function getDefaultDiffScope(kind: DocumentKind): DiffScope {
  return kind === "FD" ? "business_requirement" : "all";
}

function mapToPrismaDiffStatus(status: DiffStatus): PrismaDiffStatus {
  switch (status) {
    case "added":
      return "ADDED";
    case "modified":
      return "MODIFIED";
    case "breaking":
      return "BREAKING";
    default:
      return "UNCHANGED";
  }
}

function mapFromPrismaDiffStatus(status: PrismaDiffStatus): DiffStatus {
  switch (status) {
    case "ADDED":
      return "added";
    case "MODIFIED":
      return "modified";
    case "BREAKING":
      return "breaking";
    default:
      return "unchanged";
  }
}

export interface DiffPairResult {
  items: ComputedDiffRow[];
  counts: DiffSummaryCounts;
  scope: DiffScope;
  computedAt: string;
}

export async function getOrComputeDocumentComparison(params: {
  projectId: string;
  kind: DocumentKind;
  sourceDocId: string;
  targetDocId: string;
  scope?: DiffScope;
  forceRefresh?: boolean;
}): Promise<DiffPairResult> {
  const { projectId, kind, sourceDocId, targetDocId, forceRefresh = false } =
    params;
  const defaultScope = getDefaultDiffScope(kind);
  const scope = params.scope ?? defaultScope;
  const shouldUseCache = scope === defaultScope;

  if (sourceDocId === targetDocId) {
    return {
      items: [],
      counts: { added: 0, modified: 0, breaking: 0, unchanged: 0 },
      scope,
      computedAt: new Date().toISOString(),
    };
  }

  const [sourceDoc, targetDoc] = await Promise.all([
    prisma.document.findFirst({
      where: { id: sourceDocId, projectId },
      select: {
        id: true,
        kind: true,
        markdownContent: true,
        updatedAt: true,
      },
    }),
    prisma.document.findFirst({
      where: { id: targetDocId, projectId },
      select: {
        id: true,
        kind: true,
        markdownContent: true,
        updatedAt: true,
      },
    }),
  ]);

  if (!sourceDoc || !targetDoc) {
    throw new Error("Dokumen sumber atau target tidak ditemukan.");
  }

  const existing =
    !shouldUseCache || forceRefresh
      ? null
      : await prisma.documentComparison.findUnique({
          where: {
            sourceDocumentId_targetDocumentId: {
              sourceDocumentId: sourceDoc.id,
              targetDocumentId: targetDoc.id,
            },
          },
          include: {
            items: {
              orderBy: { sortOrder: "asc" },
            },
          },
        });

  const isFresh =
    existing !== null &&
    existing.createdAt >= sourceDoc.updatedAt &&
    existing.createdAt >= targetDoc.updatedAt;

  if (existing && isFresh) {
    return {
      items: existing.items.map((item) => {
        const status = mapFromPrismaDiffStatus(item.status);
        return {
          row: {
            id: item.id,
            category: item.category,
            field: item.fieldName,
            emptyLabel: item.emptyLabel ?? undefined,
            values: {
              [sourceDoc.id]: item.sourceValue,
              [targetDoc.id]: item.targetValue,
            },
          },
          sourceValue: item.sourceValue,
          targetValue: item.targetValue,
          status,
        };
      }),
      counts: {
        added: existing.addedCount,
        modified: existing.modifiedCount,
        breaking: existing.breakingCount,
        unchanged: existing.unchangedCount,
      },
      scope,
      computedAt: existing.createdAt.toISOString(),
    };
  }

  const diff = computeMarkdownDiff(
    sourceDoc.markdownContent,
    targetDoc.markdownContent,
    { scope }
  );
  const now = new Date();

  if (shouldUseCache) {
    await prisma.$transaction(async (tx) => {
      const comparison = await tx.documentComparison.upsert({
        where: {
          sourceDocumentId_targetDocumentId: {
            sourceDocumentId: sourceDoc.id,
            targetDocumentId: targetDoc.id,
          },
        },
        update: {
          kind,
          addedCount: diff.counts.added,
          modifiedCount: diff.counts.modified,
          breakingCount: diff.counts.breaking,
          unchangedCount: diff.counts.unchanged,
          createdAt: now,
        },
        create: {
          projectId,
          kind,
          sourceDocumentId: sourceDoc.id,
          targetDocumentId: targetDoc.id,
          addedCount: diff.counts.added,
          modifiedCount: diff.counts.modified,
          breakingCount: diff.counts.breaking,
          unchangedCount: diff.counts.unchanged,
          createdAt: now,
        },
      });

      await tx.documentDiffItem.deleteMany({
        where: { comparisonId: comparison.id },
      });

      if (diff.entries.length > 0) {
        await tx.documentDiffItem.createMany({
          data: diff.entries.map((entry, idx) => ({
            comparisonId: comparison.id,
            category: entry.category,
            fieldName: entry.field,
            status: mapToPrismaDiffStatus(entry.status),
            sourceValue: entry.sourceValue,
            targetValue: entry.targetValue,
            emptyLabel: entry.emptyLabel,
            sortOrder: idx,
          })),
        });
      }
    });
  }

  return {
    items: diff.entries.map((entry) => ({
      row: {
        id: entry.key,
        category: entry.category,
        field: entry.field,
        emptyLabel: entry.emptyLabel ?? undefined,
        values: {
          [sourceDoc.id]: entry.sourceValue,
          [targetDoc.id]: entry.targetValue,
        },
      },
      sourceValue: entry.sourceValue,
      targetValue: entry.targetValue,
      status: entry.status,
    })),
    counts: diff.counts,
    scope,
    computedAt: now.toISOString(),
  };
}
