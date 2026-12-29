import { getActiveProjectContext, requireSessionUser } from "@/lib/auth";
import {
  buildVersionTimelineRows,
  mapDocumentRowToItem,
} from "@/lib/document-helpers";
import { prisma } from "@/lib/prisma";
import { ROLE_DISPLAY_LABELS, type ProjectCapabilities } from "@/lib/rbac";
import type { DiffScope } from "@/lib/markdown-diff";
import {
  compareSsotVersions,
  getLivingCatalogData,
} from "@/lib/ssot-service";
import {
  getDefaultDiffScope,
  getOrComputeDocumentComparison,
} from "@/lib/version-compare";
import type { ComputedDiffRow, DiffSummaryCounts } from "@/lib/version-diff";
import type {
  ApiBodyField,
  ApiEndpoint,
  ApiHeaderField,
  ApiQueryParam,
  BusinessRule,
  DocumentItem,
  DocumentKind,
  MiniVersionGroup,
  ProjectInfo,
  SsotRequirementItem,
  UserProfile,
  VersionDataset,
} from "@/types/centrion";

function formatRelativeTime(date: Date): string {
  const diffMs = Date.now() - date.getTime();
  const diffMinutes = Math.floor(diffMs / 60_000);
  if (diffMinutes < 1) return "Updated just now";
  if (diffMinutes < 60) return `Updated ${diffMinutes} min ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) {
    return `Updated ${diffHours} hour${diffHours === 1 ? "" : "s"} ago`;
  }
  const diffDays = Math.floor(diffHours / 24);
  return `Updated ${diffDays} day${diffDays === 1 ? "" : "s"} ago`;
}

function formatDateEn(date: Date): string {
  return date.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

async function getAuthorizedProjectContext() {
  const user = await requireSessionUser();
  return getActiveProjectContext(user);
}

export async function getActiveUserProfile(): Promise<UserProfile> {
  const user = await requireSessionUser();

  return {
    name: user.fullName,
    role: ROLE_DISPLAY_LABELS[user.role] ?? user.role,
    email: user.email,
    avatarUrl: user.avatarUrl ?? "/images/avatar-user.webp",
  };
}

export interface DashboardData {
  project: ProjectInfo;
  businessRules: BusinessRule[];
  endpoints: ApiEndpoint[];
  versionGroups: MiniVersionGroup[];
  capabilities: ProjectCapabilities;
}

export async function getDashboardData(): Promise<DashboardData> {
  const { project: activeProject, capabilities } =
    await getAuthorizedProjectContext();

  const [
    environments,
    currentSummary,
    rules,
    endpoints,
    docs,
    latestRequirement,
  ] = await Promise.all([
    prisma.projectEnvironment.findMany({
      where: { projectId: activeProject.id },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.projectSummary.findFirst({
      where: { projectId: activeProject.id, isCurrent: true },
      orderBy: { createdAt: "desc" },
    }),
    prisma.businessRule.findMany({
      where: { projectId: activeProject.id },
      orderBy: { sortOrder: "asc" },
    }),
    prisma.apiEndpoint.findMany({
      where: { projectId: activeProject.id },
      orderBy: { sortOrder: "asc" },
      include: {
        fields: {
          orderBy: { sortOrder: "asc" },
        },
      },
    }),
    prisma.document.findMany({
      where: { projectId: activeProject.id },
      orderBy: [
        { kind: "asc" },
        { timelineOrder: "asc" },
        { createdAt: "asc" },
      ],
      select: {
        id: true,
        kind: true,
        title: true,
        versionLabel: true,
        previousDocumentId: true,
        effectiveDate: true,
        createdAt: true,
        updatedAt: true,
      },
    }),
    prisma.ssotRequirement.findFirst({
      where: { projectId: activeProject.id },
      orderBy: { updatedAt: "desc" },
      select: { updatedAt: true },
    }),
  ]);

  const activityTimestamps: Date[] = [
    activeProject.updatedAt,
    ...(currentSummary ? [currentSummary.createdAt] : []),
    ...environments.map((e) => e.updatedAt),
    ...rules.map((r) => r.updatedAt),
    ...endpoints.map((ep) => ep.updatedAt),
    ...docs.map((d) => d.updatedAt),
    ...(latestRequirement ? [latestRequirement.updatedAt] : []),
  ];
  const lastUpdatedAt = activityTimestamps.reduce((latest, current) =>
    current.getTime() > latest.getTime() ? current : latest
  );

  const summaryParagraphs = currentSummary
    ? currentSummary.contentMd
        .split(/\n{2,}/)
        .map((p) => p.trim())
        .filter(Boolean)
    : [];

  const project: ProjectInfo = {
    id: activeProject.slug,
    code: activeProject.code,
    name: activeProject.name,
    updatedAgo: formatRelativeTime(lastUpdatedAt),
    summaryParagraphs,
    environments: environments.map((env) => ({
      id: env.id,
      label: env.label,
      url: env.url,
      kind: env.kind === "DEVELOPMENT" ? "development" : "production",
    })),
  };

  const businessRules: BusinessRule[] = rules.map((r) => ({
    id: r.ruleCode,
    menu: r.menu,
    description: r.description,
    message: r.message,
  }));

  const mappedEndpoints: ApiEndpoint[] = endpoints.map((ep) => {
    const headers: ApiHeaderField[] = [];
    const queryParams: ApiQueryParam[] = [];
    const body: ApiBodyField[] = [];

    for (const f of ep.fields) {
      if (f.location === "HEADER") {
        headers.push({
          name: f.name,
          type: f.dataType,
          required: f.isRequired,
          description: f.description,
          example: f.example ?? undefined,
        });
      } else if (f.location === "QUERY") {
        queryParams.push({
          name: f.name,
          type: f.dataType,
          required: f.isRequired,
          description: f.description,
          example: f.example ?? undefined,
        });
      } else {
        body.push({
          name: f.name,
          type: f.dataType,
          mandatory: f.isRequired,
          description: f.description,
          versionHistory: f.versionHistory ?? "—",
          tag:
            f.changeTag === "BREAKING"
              ? "Breaking"
              : f.changeTag === "NEW"
                ? "New"
                : undefined,
        });
      }
    }

    return {
      id: ep.id,
      service: ep.serviceName,
      method: ep.method,
      path: ep.path,
      description: ep.description,
      badge:
        ep.changeBadge === "BREAKING"
          ? "Breaking Change"
          : ep.changeBadge === "NEW"
            ? "New"
            : undefined,
      breakingNote: ep.breakingNote ?? undefined,
      headers,
      queryParams,
      body,
      mockBodyJson: ep.mockBodyJson
        ? JSON.stringify(ep.mockBodyJson, null, 2)
        : "{}",
    };
  });

  const buildMiniGroup = (
    kind: DocumentKind,
    label: string,
    href: string
  ): MiniVersionGroup => {
    const kindDocs = docs.filter((d) => d.kind === kind);
    const rows = buildVersionTimelineRows(
      kindDocs.map((d) => ({
        id: d.id,
        previousDocumentId: d.previousDocumentId,
        node: {
          id: d.id,
          title: d.title,
          description: `${kind} ${d.versionLabel}`,
          date: formatDateEn(d.effectiveDate ?? d.createdAt),
          href,
        },
      }))
    );

    return {
      id: kind.toLowerCase(),
      kind,
      label,
      rows,
    };
  };

  return {
    project,
    businessRules,
    endpoints: mappedEndpoints,
    versionGroups: [
      buildMiniGroup("FD", "Functional Design (FD)", "/versioning/fd"),
      buildMiniGroup("TD", "Technical Design (TD)", "/versioning/td"),
    ],
    capabilities,
  };
}

export interface DocumentsPageData {
  documents: DocumentItem[];
  capabilities: ProjectCapabilities;
}

export async function getDocumentsData(): Promise<DocumentsPageData> {
  const { project: activeProject, capabilities } =
    await getAuthorizedProjectContext();

  const docs = await prisma.document.findMany({
    where: { projectId: activeProject.id },
    orderBy: [
      { effectiveDate: "desc" },
      { timelineOrder: "desc" },
      { createdAt: "desc" },
    ],
    include: {
      _count: {
        select: { ssotRevisions: true },
      },
    },
  });

  return {
    documents: docs.map(mapDocumentRowToItem),
    capabilities,
  };
}

export interface VersionPageData {
  dataset: VersionDataset;
  initialDiffItems: ComputedDiffRow[];
  initialCounts: DiffSummaryCounts;
  initialScope: DiffScope;
  compareMode: "ssot" | "markdown";
  baselineDocId: string;
  unmergedReadyCount: number;
  catalogRequirements: SsotRequirementItem[];
  masterMarkdown: string;
  projectCode: string;
  capabilities: ProjectCapabilities;
}

export async function getVersionDataset(
  kind: DocumentKind
): Promise<VersionPageData> {
  const { project: activeProject, capabilities } =
    await getAuthorizedProjectContext();

  const [docs, revisionCount, catalog] = await Promise.all([
    prisma.document.findMany({
      where: { projectId: activeProject.id, kind },
      orderBy: [{ timelineOrder: "asc" }, { createdAt: "asc" }],
      select: {
        id: true,
        versionLabel: true,
        title: true,
        status: true,
        revisionMode: true,
        effectiveDate: true,
        createdAt: true,
        _count: { select: { ssotRevisions: true } },
      },
    }),
    prisma.ssotRequirementRevision.count({
      where: { projectId: activeProject.id, kind },
    }),
    getLivingCatalogData({
      projectId: activeProject.id,
      projectCode: activeProject.code,
      kind,
    }),
  ]);

  const versions = docs.map((doc) => {
    const date = doc.effectiveDate ?? doc.createdAt;
    return {
      id: doc.id,
      version: doc.versionLabel,
      title: doc.title,
      date: formatDateEn(date),
      isoDate: formatIsoDate(date),
    };
  });

  const baselineDoc =
    docs.find((d) => d.revisionMode === "BASELINE") ?? docs[0];
  const defaultSourceId =
    versions.length >= 2 ? versions[versions.length - 2].id : versions[0]?.id ?? "";
  const defaultTargetId = versions[versions.length - 1]?.id ?? "";
  const initialScope = getDefaultDiffScope(kind);
  const useSsotReplay = revisionCount > 0;
  const unmergedReadyCount = docs.filter(
    (d) => d.status === "READY" && d._count.ssotRevisions === 0
  ).length;

  let initialDiffItems: ComputedDiffRow[] = [];
  let initialCounts: DiffSummaryCounts = {
    added: 0,
    modified: 0,
    breaking: 0,
    unchanged: 0,
  };

  if (versions.length >= 2 && defaultSourceId && defaultTargetId) {
    if (useSsotReplay) {
      const ssotDiff = await compareSsotVersions({
        projectId: activeProject.id,
        kind,
        sourceDocId: defaultSourceId,
        targetDocId: defaultTargetId,
      });
      initialDiffItems = ssotDiff.items;
      initialCounts = ssotDiff.counts;
    } else {
      const comparison = await getOrComputeDocumentComparison({
        projectId: activeProject.id,
        kind,
        sourceDocId: defaultSourceId,
        targetDocId: defaultTargetId,
        scope: initialScope,
      });
      initialDiffItems = comparison.items;
      initialCounts = comparison.counts;
    }
  }

  return {
    dataset: {
      kind,
      title: "Document Version",
      subtitle:
        kind === "FD"
          ? `Living SSOT Catalog & revision comparison for ${activeProject.code} Functional Design (FD).`
          : "Compare Technical Document (TD) revisions, API endpoints, payloads, and Living SSOT items.",
      breadcrumbLabel: kind === "FD" ? "Functional Design" : "Technical Document",
      sourceLabelPrefix: kind,
      totalVersionCount: versions.length,
      defaultSourceId,
      defaultTargetId,
      versions,
      rows: [],
    },
    initialDiffItems,
    initialCounts,
    initialScope,
    compareMode: useSsotReplay ? "ssot" : "markdown",
    baselineDocId: baselineDoc?.id ?? "",
    unmergedReadyCount,
    catalogRequirements: catalog.requirements,
    masterMarkdown: catalog.masterMarkdown,
    projectCode: activeProject.code,
    capabilities,
  };
}
