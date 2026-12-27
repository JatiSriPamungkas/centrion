import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import type {
  ApiBodyField,
  ApiEndpoint,
  ApiHeaderField,
  ApiQueryParam,
  BusinessRule,
  DiffRow,
  DiffStatus,
  DocumentItem,
  DocumentKind,
  MiniVersionGroup,
  ProjectInfo,
  UserProfile,
  VersionDataset,
} from "@/types/centrion";

const ROLE_DISPLAY_LABELS: Record<string, string> = {
  ADMIN: "Administrator",
  SA: "System Analyst",
  PM: "Project Manager",
  DEVELOPER: "Developer",
  QA: "QA Engineer",
  VIEWER: "Viewer",
};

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

function formatDateId(date: Date): string {
  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function mapPrismaDiffStatus(status: string): DiffStatus {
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

async function getActiveProjectRecord() {
  const project = await prisma.project.findFirst({
    where: { status: "ACTIVE" },
    orderBy: { createdAt: "asc" },
  });

  if (!project) {
    throw new Error(
      "No active project found in database. Run `npx prisma db seed` to seed the IDMS reference project."
    );
  }

  return project;
}

export async function getActiveUserProfile(): Promise<UserProfile> {
  await connection();
  const user = await prisma.user.findFirst({
    where: { status: "ACTIVE" },
    orderBy: { createdAt: "asc" },
    select: {
      fullName: true,
      role: true,
      email: true,
      avatarUrl: true,
    },
  });

  if (!user) {
    return {
      name: "Centrion User",
      role: "Viewer",
      email: "user@centrion.local",
      avatarUrl: "/images/avatar-user.webp",
    };
  }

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
}

export async function getDashboardData(): Promise<DashboardData> {
  await connection();
  const activeProject = await getActiveProjectRecord();

  const [environments, currentSummary, rules, endpoints, docs] =
    await Promise.all([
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
        orderBy: [{ kind: "asc" }, { timelineOrder: "asc" }],
        select: {
          id: true,
          kind: true,
          title: true,
          versionLabel: true,
          effectiveDate: true,
          createdAt: true,
        },
      }),
    ]);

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
    updatedAgo: formatRelativeTime(activeProject.updatedAt),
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
    const nodes = kindDocs.map((d) => ({
      id: d.id,
      title: d.title,
      description: `${kind} ${d.versionLabel}`,
      date: formatDateEn(d.effectiveDate ?? d.createdAt),
      href,
    }));

    // Display first 2 baseline nodes side-by-side, remaining nodes stacked cleanly.
    const rows =
      nodes.length <= 2
        ? nodes.length > 0
          ? [nodes]
          : []
        : [nodes.slice(0, 2), ...nodes.slice(2).map((n) => [n])];

    return {
      id: kind.toLowerCase(),
      kind,
      label,
      rows,
    };
  };

  const versionGroups: MiniVersionGroup[] = [
    buildMiniGroup("FD", "Functional Design (FD)", "/versioning/fd"),
    buildMiniGroup("TD", "Technical Design (TD)", "/versioning/td"),
  ];

  return {
    project,
    businessRules,
    endpoints: mappedEndpoints,
    versionGroups,
  };
}

export async function getDocumentsData(): Promise<DocumentItem[]> {
  await connection();
  const activeProject = await getActiveProjectRecord();

  const docs = await prisma.document.findMany({
    where: { projectId: activeProject.id },
    orderBy: [{ kind: "asc" }, { effectiveDate: "desc" }, { timelineOrder: "desc" }],
  });

  return docs.map((doc) => ({
    id: doc.id,
    filename: doc.filename,
    kind: doc.kind,
    versionLabel: doc.versionLabel,
    status: doc.status === "READY" ? "Ready" : "Draft",
    sourcePdf: doc.sourcePdfName ?? `${doc.filename}.pdf`,
    dateLabel: formatDateId(doc.effectiveDate ?? doc.createdAt),
    title: doc.title,
    markdown: doc.markdownContent,
  }));
}

export async function getVersionDataset(
  kind: DocumentKind
): Promise<VersionDataset> {
  await connection();
  const activeProject = await getActiveProjectRecord();

  const [docs, comparisons] = await Promise.all([
    prisma.document.findMany({
      where: { projectId: activeProject.id, kind },
      orderBy: { timelineOrder: "asc" },
    }),
    prisma.documentComparison.findMany({
      where: { projectId: activeProject.id, kind },
      include: {
        items: {
          orderBy: { sortOrder: "asc" },
        },
      },
    }),
  ]);

  const versions = docs.map((doc) => {
    const date = doc.effectiveDate ?? doc.createdAt;
    return {
      id: doc.versionLabel,
      docId: doc.id,
      version: doc.versionLabel,
      title: doc.title,
      date: formatDateEn(date),
      isoDate: formatIsoDate(date),
    };
  });

  const versionByDocId = new Map(versions.map((v) => [v.docId, v.version]));

  // Reconstruct per-field value history across all versions from cached comparisons
  const rowMap = new Map<string, DiffRow>();
  for (const comparison of comparisons) {
    const srcVer = versionByDocId.get(comparison.sourceDocumentId);
    const tgtVer = versionByDocId.get(comparison.targetDocumentId);
    if (!srcVer || !tgtVer) continue;

    for (const item of comparison.items) {
      const key = `${item.category}::${item.fieldName}`;
      const existing = rowMap.get(key) ?? {
        id: key,
        category: item.category,
        field: item.fieldName,
        emptyLabel: item.emptyLabel ?? undefined,
        statusByTarget: {},
        values: {},
      };

      existing.values[srcVer] = item.sourceValue;
      existing.values[tgtVer] = item.targetValue;
      if (item.emptyLabel && !existing.emptyLabel) {
        existing.emptyLabel = item.emptyLabel;
      }

      const mappedStatus = mapPrismaDiffStatus(item.status);
      if (mappedStatus === "breaking" || mappedStatus === "modified") {
        existing.statusByTarget = {
          ...existing.statusByTarget,
          [tgtVer]: mappedStatus,
        };
      }

      rowMap.set(key, existing);
    }
  }

  const versionIds = versions.map((v) => v.id);
  const defaultSourceId = versionIds.includes("v1.1")
    ? "v1.1"
    : versionIds[Math.max(0, versionIds.length - 2)] ?? "";
  const defaultTargetId = versionIds.includes("v2.0")
    ? "v2.0"
    : versionIds[versionIds.length - 1] ?? "";

  return {
    kind,
    title: "Document Version",
    subtitle:
      kind === "FD"
        ? `Compare Functional Design (FD) revisions, business rules, and screen behaviors across ${activeProject.code} versions.`
        : "Compare Technical Document (TD) revisions, API endpoints, payloads, and linked FD metadata across versions.",
    breadcrumbLabel: kind === "FD" ? "Functional Design" : "Technical Document",
    sourceLabelPrefix: kind,
    totalVersionCount: versions.length,
    defaultSourceId,
    defaultTargetId,
    versions: versions.map(({ id, version, title, date, isoDate }) => ({
      id,
      version,
      title,
      date,
      isoDate,
    })),
    rows: Array.from(rowMap.values()),
  };
}
