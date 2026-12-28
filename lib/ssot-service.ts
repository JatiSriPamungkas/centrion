import { prisma } from "@/lib/prisma";
import {
  assignUniqueRequirementMatches,
  buildMasterSsotMarkdown,
  diffCatalogSnapshots,
  extractCatalogCandidates,
  formatSsotCode,
  normalizeCompareText,
  replayCatalogSnapshot,
  type MatchableRequirement,
  type ReplayDocumentRef,
  type ReplayRevisionRef,
} from "@/lib/ssot-catalog";
import type { ComputedDiffRow, DiffSummaryCounts } from "@/lib/version-diff";
import type {
  DocumentKind,
  DocumentRevisionMode,
  MergeCandidatePreview,
  MergeMappingInput,
  SsotBucket,
  SsotRequirementItem,
  SsotRequirementStatus,
  SsotRevisionHistoryItem,
} from "@/types/centrion";

export interface MergePreviewResult {
  documentId: string;
  filename: string;
  versionLabel: string;
  kind: DocumentKind;
  suggestedMode: DocumentRevisionMode;
  hasExistingBaseline: boolean;
  candidates: MergeCandidatePreview[];
  existingRequirements: {
    id: string;
    ssotCode: string;
    bucket: SsotBucket;
    title: string;
    category: string;
    lastSourceRef: string;
  }[];
}

export async function previewDocumentMerge(params: {
  projectId: string;
  documentId: string;
}): Promise<MergePreviewResult> {
  const { projectId, documentId } = params;

  const doc = await prisma.document.findFirst({
    where: { id: documentId, projectId },
    select: {
      id: true,
      filename: true,
      versionLabel: true,
      kind: true,
      revisionMode: true,
      markdownContent: true,
    },
  });

  if (!doc) {
    throw new Error("Dokumen tidak ditemukan.");
  }

  const [existingReqs, otherReadyCount] = await Promise.all([
    prisma.ssotRequirement.findMany({
      where: {
        projectId,
        kind: doc.kind,
        status: "ACTIVE",
      },
      orderBy: [{ bucket: "asc" }, { sortOrder: "asc" }],
      select: {
        id: true,
        ssotCode: true,
        bucket: true,
        category: true,
        title: true,
        content: true,
        lastSourceRef: true,
      },
    }),
    prisma.document.count({
      where: {
        projectId,
        kind: doc.kind,
        status: "READY",
        id: { not: doc.id },
      },
    }),
  ]);

  const rawCandidates = extractCatalogCandidates(doc.markdownContent, doc.kind);
  const matchPool: MatchableRequirement[] = existingReqs.map((r) => ({
    id: r.id,
    ssotCode: r.ssotCode,
    bucket: r.bucket,
    category: r.category,
    title: r.title,
    content: r.content,
  }));

  const uniqueSuggestions = assignUniqueRequirementMatches(
    rawCandidates,
    matchPool
  );
  const candidates: MergeCandidatePreview[] = rawCandidates.map((cand) => {
    const suggestion = uniqueSuggestions.get(cand.candidateKey);
    return {
      ...cand,
      suggestedMatchId: suggestion?.match.id ?? null,
      suggestedMatchCode: suggestion?.match.ssotCode ?? null,
      suggestedMatchTitle: suggestion?.match.title ?? null,
      suggestedScore: suggestion?.score ?? 0,
    };
  });

  const hasExistingBaseline = otherReadyCount > 0;
  const suggestedMode: DocumentRevisionMode = hasExistingBaseline
    ? "INCREMENTAL"
    : "BASELINE";

  return {
    documentId: doc.id,
    filename: doc.filename,
    versionLabel: doc.versionLabel,
    kind: doc.kind,
    suggestedMode,
    hasExistingBaseline,
    candidates,
    existingRequirements: existingReqs.map((r) => ({
      id: r.id,
      ssotCode: r.ssotCode,
      bucket: r.bucket,
      title: r.title,
      category: r.category,
      lastSourceRef: r.lastSourceRef,
    })),
  };
}

function parseCodeSequence(ssotCode: string): number {
  const match = ssotCode.match(/(\d+)$/);
  return match ? Number.parseInt(match[1], 10) : 0;
}

/**
 * Rebuilds current `ssot_requirements` materialized state from all READY docs & their revisions.
 * Called cleanly after unmerge or delete so state never drifts!
 */
export async function rebuildMaterializedRequirements(
  projectId: string,
  kind: DocumentKind
): Promise<void> {
  const [readyDocs, revisions, allReqs] = await Promise.all([
    prisma.document.findMany({
      where: { projectId, kind, status: "READY" },
      orderBy: [{ timelineOrder: "asc" }, { createdAt: "asc" }],
      select: { id: true, revisionMode: true, timelineOrder: true, versionLabel: true },
    }),
    prisma.ssotRequirementRevision.findMany({
      where: { projectId, kind },
      orderBy: { createdAt: "asc" },
      select: {
        id: true,
        requirementId: true,
        documentId: true,
        ssotCode: true,
        bucket: true,
        category: true,
        title: true,
        sourceRef: true,
        changeType: true,
        nextContent: true,
      },
    }),
    prisma.ssotRequirement.findMany({
      where: { projectId, kind },
      select: { id: true },
    }),
  ]);

  const revsByDoc = new Map<string, typeof revisions>();
  for (const rev of revisions) {
    const list = revsByDoc.get(rev.documentId) ?? [];
    list.push(rev);
    revsByDoc.set(rev.documentId, list);
  }

  const reqWithAnyRev = new Set<string>(revisions.map((r) => r.requirementId));
  const orphanIds = allReqs
    .map((r) => r.id)
    .filter((id) => !reqWithAnyRev.has(id));

  const latestByReq = new Map<
    string,
    {
      bucket: SsotBucket;
      category: string;
      title: string;
      content: string;
      status: SsotRequirementStatus;
      firstDocumentId: string;
      lastDocumentId: string;
      lastSourceRef: string;
    }
  >();

  for (const doc of readyDocs) {
    if (doc.revisionMode === "BASELINE") {
      latestByReq.clear();
    }
    const docRevs = revsByDoc.get(doc.id) ?? [];
    for (const rev of docRevs) {
      const prev = latestByReq.get(rev.requirementId);
      latestByReq.set(rev.requirementId, {
        bucket: rev.bucket,
        category: rev.category,
        title: rev.title,
        content: rev.nextContent,
        status: rev.changeType === "DEPRECATED" ? "DEPRECATED" : "ACTIVE",
        firstDocumentId: prev?.firstDocumentId ?? doc.id,
        lastDocumentId: doc.id,
        lastSourceRef: rev.sourceRef,
      });
    }
  }

  await prisma.$transaction(async (tx) => {
    if (orphanIds.length > 0) {
      await tx.ssotRequirement.deleteMany({
        where: { id: { in: orphanIds } },
      });
    }

    for (const [reqId, state] of latestByReq.entries()) {
      await tx.ssotRequirement.update({
        where: { id: reqId },
        data: {
          bucket: state.bucket,
          category: state.category,
          title: state.title,
          content: state.content,
          status: state.status,
          firstDocumentId: state.firstDocumentId,
          lastDocumentId: state.lastDocumentId,
          lastSourceRef: state.lastSourceRef,
        },
      });
    }

    // Any remaining requirement not in latestByReq (e.g. replaced by a newer BASELINE) stays DEPRECATED
    const survivingReqIds = [...latestByReq.keys()];
    await tx.ssotRequirement.updateMany({
      where: {
        projectId,
        kind,
        ...(survivingReqIds.length > 0 ? { id: { notIn: survivingReqIds } } : {}),
      },
      data: { status: "DEPRECATED" },
    });
  });
}

export async function commitDocumentMerge(params: {
  projectId: string;
  documentId: string;
  userId: string;
  revisionMode: DocumentRevisionMode;
  mappings: MergeMappingInput[];
}): Promise<{
  addedCount: number;
  modifiedCount: number;
  skippedUnchangedCount: number;
  totalCatalogActive: number;
}> {
  const { projectId, documentId, userId, revisionMode, mappings } = params;

  const doc = await prisma.document.findFirst({
    where: { id: documentId, projectId },
    select: {
      id: true,
      kind: true,
      markdownContent: true,
    },
  });
  if (!doc) {
    throw new Error("Dokumen tidak ditemukan.");
  }

  const candidates = extractCatalogCandidates(doc.markdownContent, doc.kind);
  const mappingByKey = new Map(
    mappings.map((m) => [m.candidateKey, m.targetRequirementId])
  );

  const summary = await prisma.$transaction(
    async (tx) => {
      // Remove any previous revisions for this document so re-merging is 100% idempotent
      await tx.ssotRequirementRevision.deleteMany({
        where: { documentId: doc.id },
      });

      const existingReqs = await tx.ssotRequirement.findMany({
        where: { projectId, kind: doc.kind },
        select: {
          id: true,
          ssotCode: true,
          content: true,
          sortOrder: true,
          status: true,
        },
      });

      const existingById = new Map(existingReqs.map((r) => [r.id, r]));
      const usedTargetIds = new Set<string>();
      if (revisionMode === "INCREMENTAL") {
        for (const cand of candidates) {
          const mappedId = mappingByKey.get(cand.candidateKey) ?? null;
          if (!mappedId) continue;
          const req = existingById.get(mappedId);
          if (!req) continue;
          if (usedTargetIds.has(mappedId)) {
            throw new Error(
              `Dua item di dokumen ini sama-sama diarahkan ke ${req.ssotCode}. Pilih satu item saja untuk update ${req.ssotCode}, dan biarkan lainnya sebagai item baru.`
            );
          }
          usedTargetIds.add(mappedId);
        }
      }
      let maxSeq = existingReqs.reduce(
        (m, r) => Math.max(m, parseCodeSequence(r.ssotCode)),
        0
      );
      let maxOrder = existingReqs.reduce((m, r) => Math.max(m, r.sortOrder), 0);

      let addedCount = 0;
      let modifiedCount = 0;
      let skippedUnchangedCount = 0;
      const now = new Date();

      for (const cand of candidates) {
        const mappedId =
          revisionMode === "INCREMENTAL"
            ? mappingByKey.get(cand.candidateKey) ?? null
            : null;
        const targetReq = mappedId ? existingById.get(mappedId) ?? null : null;

        if (targetReq) {
          const sameContent =
            normalizeCompareText(targetReq.content) ===
            normalizeCompareText(cand.content);
          if (sameContent && targetReq.status === "ACTIVE") {
            skippedUnchangedCount += 1;
            continue;
          }

          await tx.ssotRequirement.update({
            where: { id: targetReq.id },
            data: {
              bucket: cand.bucket,
              category: cand.category,
              title: cand.title,
              content: cand.content,
              status: "ACTIVE",
              lastDocumentId: doc.id,
              lastSourceRef: cand.sourceRef,
            },
          });

          await tx.ssotRequirementRevision.create({
            data: {
              projectId,
              kind: doc.kind,
              requirementId: targetReq.id,
              documentId: doc.id,
              ssotCode: targetReq.ssotCode,
              bucket: cand.bucket,
              category: cand.category,
              title: cand.title,
              sourceRef: cand.sourceRef,
              changeType: "MODIFIED",
              prevContent: targetReq.content,
              nextContent: cand.content,
              createdAt: now,
            },
          });
          modifiedCount += 1;
        } else {
          maxSeq += 1;
          maxOrder += 1;
          const ssotCode = formatSsotCode(doc.kind, maxSeq);

          const createdReq = await tx.ssotRequirement.create({
            data: {
              projectId,
              kind: doc.kind,
              ssotCode,
              bucket: cand.bucket,
              category: cand.category,
              title: cand.title,
              content: cand.content,
              status: "ACTIVE",
              firstDocumentId: doc.id,
              lastDocumentId: doc.id,
              lastSourceRef: cand.sourceRef,
              sortOrder: maxOrder,
            },
          });

          await tx.ssotRequirementRevision.create({
            data: {
              projectId,
              kind: doc.kind,
              requirementId: createdReq.id,
              documentId: doc.id,
              ssotCode,
              bucket: cand.bucket,
              category: cand.category,
              title: cand.title,
              sourceRef: cand.sourceRef,
              changeType: "ADDED",
              prevContent: null,
              nextContent: cand.content,
              createdAt: now,
            },
          });
          addedCount += 1;
        }
      }

      await tx.document.update({
        where: { id: doc.id },
        data: {
          status: "READY",
          revisionMode,
          approvedById: userId,
          approvedAt: now,
        },
      });

      return { addedCount, modifiedCount, skippedUnchangedCount };
    },
    { maxWait: 10_000, timeout: 60_000 }
  );

  // Materialize cleanly (also marks superseded items DEPRECATED if a new BASELINE was committed)
  await rebuildMaterializedRequirements(projectId, doc.kind);

  const totalCatalogActive = await prisma.ssotRequirement.count({
    where: { projectId, kind: doc.kind, status: "ACTIVE" },
  });

  return { ...summary, totalCatalogActive };
}

export async function unmergeDocument(params: {
  projectId: string;
  documentId: string;
}): Promise<void> {
  const { projectId, documentId } = params;

  const doc = await prisma.document.findFirst({
    where: { id: documentId, projectId },
    select: { id: true, kind: true },
  });
  if (!doc) return;

  await prisma.$transaction([
    prisma.ssotRequirementRevision.deleteMany({
      where: { documentId: doc.id },
    }),
    prisma.document.update({
      where: { id: doc.id },
      data: {
        status: "DRAFT",
        approvedById: null,
        approvedAt: null,
      },
    }),
  ]);

  await rebuildMaterializedRequirements(projectId, doc.kind);
}

/**
 * O(N) live snapshot comparison directly from `ssot_requirement_revisions`.
 * Zero Markdown reparsing, zero N*N pairwise comparison rows written to PostgreSQL!
 */
export async function compareSsotVersions(params: {
  projectId: string;
  kind: DocumentKind;
  sourceDocId: string;
  targetDocId: string;
  bucketFilter?: "ALL" | SsotBucket;
}): Promise<{
  items: ComputedDiffRow[];
  counts: DiffSummaryCounts;
  mode: "ssot";
}> {
  const {
    projectId,
    kind,
    sourceDocId,
    targetDocId,
    bucketFilter = "ALL",
  } = params;

  const [readyDocs, revisions] = await Promise.all([
    prisma.document.findMany({
      where: { projectId, kind, status: "READY" },
      orderBy: [{ timelineOrder: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        revisionMode: true,
        timelineOrder: true,
        versionLabel: true,
      },
    }),
    prisma.ssotRequirementRevision.findMany({
      where: { projectId, kind },
      orderBy: { createdAt: "asc" },
      select: {
        requirementId: true,
        documentId: true,
        ssotCode: true,
        bucket: true,
        category: true,
        title: true,
        sourceRef: true,
        changeType: true,
        nextContent: true,
      },
    }),
  ]);

  const orderedDocs: ReplayDocumentRef[] = readyDocs.map((d) => ({
    id: d.id,
    revisionMode: d.revisionMode,
    timelineOrder: d.timelineOrder,
    versionLabel: d.versionLabel,
  }));

  const revRefs: ReplayRevisionRef[] = revisions.map((r) => ({
    requirementId: r.requirementId,
    documentId: r.documentId,
    ssotCode: r.ssotCode,
    bucket: r.bucket,
    category: r.category,
    title: r.title,
    sourceRef: r.sourceRef,
    changeType: r.changeType,
    nextContent: r.nextContent,
  }));

  const sourceSnap = replayCatalogSnapshot(orderedDocs, revRefs, sourceDocId);
  const targetSnap = replayCatalogSnapshot(orderedDocs, revRefs, targetDocId);
  const diff = diffCatalogSnapshots(sourceSnap, targetSnap, bucketFilter);

  return {
    items: diff.items,
    counts: diff.counts,
    mode: "ssot",
  };
}

export async function getLivingCatalogData(params: {
  projectId: string;
  projectCode: string;
  kind: DocumentKind;
}): Promise<{
  requirements: SsotRequirementItem[];
  masterMarkdown: string;
}> {
  const { projectId, projectCode, kind } = params;

  const rows = await prisma.ssotRequirement.findMany({
    where: { projectId, kind },
    orderBy: [{ status: "asc" }, { sortOrder: "asc" }],
    include: {
      firstDocument: { select: { versionLabel: true } },
      lastDocument: { select: { versionLabel: true } },
      _count: { select: { revisions: true } },
    },
  });

  const requirements: SsotRequirementItem[] = rows.map((r) => ({
    id: r.id,
    ssotCode: r.ssotCode,
    kind: r.kind,
    bucket: r.bucket,
    category: r.category,
    title: r.title,
    content: r.content,
    status: r.status,
    lastSourceRef: r.lastSourceRef,
    firstVersionLabel: r.firstDocument?.versionLabel ?? null,
    lastVersionLabel: r.lastDocument?.versionLabel ?? null,
    revisionCount: r._count.revisions,
    updatedAtIso: r.updatedAt.toISOString(),
  }));

  const masterMarkdown = buildMasterSsotMarkdown(
    projectCode,
    kind,
    requirements
  );

  return { requirements, masterMarkdown };
}

export async function getRequirementHistory(params: {
  projectId: string;
  requirementId: string;
}): Promise<SsotRevisionHistoryItem[]> {
  const rows = await prisma.ssotRequirementRevision.findMany({
    where: {
      projectId: params.projectId,
      requirementId: params.requirementId,
    },
    orderBy: { createdAt: "desc" },
    include: {
      document: { select: { versionLabel: true, title: true } },
    },
  });

  return rows.map((r) => ({
    id: r.id,
    ssotCode: r.ssotCode,
    documentVersionLabel: r.document.versionLabel,
    documentTitle: r.document.title,
    sourceRef: r.sourceRef,
    changeType: r.changeType,
    prevContent: r.prevContent,
    nextContent: r.nextContent,
    createdAtIso: r.createdAt.toISOString(),
  }));
}
