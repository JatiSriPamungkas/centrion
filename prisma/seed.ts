import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import { PrismaClient } from "../lib/generated/prisma/client";
import type {
  ChangeTag,
  DiffStatus as PrismaDiffStatus,
  EndpointFieldLocation,
  EnvironmentKind,
  HttpMethod,
} from "../lib/generated/prisma/enums";
import {
  FD_VERSION_DATASET,
  IDMS_API_ENDPOINTS,
  IDMS_BUSINESS_RULES,
  IDMS_DOCUMENTS,
  IDMS_PROJECT,
  MOCK_USER,
  TD_VERSION_DATASET,
} from "../data/idms";
import { hashPassword } from "../lib/password";
import { computeDiffRows } from "../lib/version-diff";
import type { VersionDataset } from "../types/centrion";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set in .env");
}

const pool = new pg.Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

function mapChangeTag(tag?: "New" | "Breaking" | "Breaking Change"): ChangeTag {
  if (tag === "New") return "NEW";
  if (tag === "Breaking" || tag === "Breaking Change") return "BREAKING";
  return "NONE";
}

function mapDiffStatus(status: string): PrismaDiffStatus {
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

async function seedDatasetComparisons(
  projectId: string,
  dataset: VersionDataset,
  docIdByVersion: Map<string, string>,
  aiSyncRunId: string
) {
  for (const source of dataset.versions) {
    for (const target of dataset.versions) {
      if (source.id === target.id) continue;

      const sourceDocumentId = docIdByVersion.get(source.id);
      const targetDocumentId = docIdByVersion.get(target.id);
      if (!sourceDocumentId || !targetDocumentId) continue;

      const { items, counts } = computeDiffRows(dataset.rows, source.id, target.id);

      const comparison = await prisma.documentComparison.upsert({
        where: {
          sourceDocumentId_targetDocumentId: {
            sourceDocumentId,
            targetDocumentId,
          },
        },
        update: {
          kind: dataset.kind,
          addedCount: counts.added,
          modifiedCount: counts.modified,
          breakingCount: counts.breaking,
          unchangedCount: counts.unchanged,
          aiSyncRunId,
        },
        create: {
          projectId,
          kind: dataset.kind,
          sourceDocumentId,
          targetDocumentId,
          aiSyncRunId,
          addedCount: counts.added,
          modifiedCount: counts.modified,
          breakingCount: counts.breaking,
          unchangedCount: counts.unchanged,
        },
      });

      await prisma.documentDiffItem.deleteMany({
        where: { comparisonId: comparison.id },
      });

      await prisma.documentDiffItem.createMany({
        data: items.map((item, index) => ({
          comparisonId: comparison.id,
          category: item.row.category,
          fieldName: item.row.field,
          status: mapDiffStatus(item.status),
          sourceValue: item.sourceValue,
          targetValue: item.targetValue,
          emptyLabel: item.row.emptyLabel ?? null,
          sortOrder: index,
        })),
      });
    }
  }
}

async function main() {
  // 1. Seed default internal users (System Analyst + Viewer for RBAC testing)
  const devPassword = process.env.SEED_DEFAULT_PASSWORD ?? "Centrion!2026";
  const forceResetPassword = Boolean(process.env.SEED_DEFAULT_PASSWORD);
  const existingSa = await prisma.user.findUnique({
    where: { email: MOCK_USER.email },
    select: { passwordHash: true },
  });
  const user = await prisma.user.upsert({
    where: { email: MOCK_USER.email },
    update: {
      fullName: MOCK_USER.name,
      role: "SA",
      avatarUrl: MOCK_USER.avatarUrl,
      status: "ACTIVE",
      ...(forceResetPassword ||
      !existingSa ||
      !existingSa.passwordHash.startsWith("scrypt:")
        ? { passwordHash: hashPassword(devPassword) }
        : {}),
    },
    create: {
      email: MOCK_USER.email,
      passwordHash: hashPassword(devPassword),
      fullName: MOCK_USER.name,
      role: "SA",
      avatarUrl: MOCK_USER.avatarUrl,
      status: "ACTIVE",
    },
  });

  const existingViewer = await prisma.user.findUnique({
    where: { email: "viewer@gmail.com" },
    select: { passwordHash: true },
  });
  const viewerUser = await prisma.user.upsert({
    where: { email: "viewer@gmail.com" },
    update: {
      fullName: "Demo Viewer",
      role: "VIEWER",
      status: "ACTIVE",
      ...(forceResetPassword ||
      !existingViewer ||
      !existingViewer.passwordHash.startsWith("scrypt:")
        ? { passwordHash: hashPassword(devPassword) }
        : {}),
    },
    create: {
      email: "viewer@gmail.com",
      passwordHash: hashPassword(devPassword),
      fullName: "Demo Viewer",
      role: "VIEWER",
      status: "ACTIVE",
    },
  });

  // 2. Seed IDMS reference project
  const project = await prisma.project.upsert({
    where: { code: IDMS_PROJECT.code },
    update: {
      name: IDMS_PROJECT.name,
      slug: IDMS_PROJECT.id,
      status: "ACTIVE",
    },
    create: {
      code: IDMS_PROJECT.code,
      name: IDMS_PROJECT.name,
      slug: IDMS_PROJECT.id,
      description:
        "Reference knowledge base for Inventory & Dealer Management System (IDMS).",
      status: "ACTIVE",
      createdById: user.id,
    },
  });

  // 3. Seed project memberships
  await prisma.projectMember.upsert({
    where: {
      projectId_userId: {
        projectId: project.id,
        userId: user.id,
      },
    },
    update: { role: "SA" },
    create: {
      projectId: project.id,
      userId: user.id,
      role: "SA",
    },
  });

  await prisma.projectMember.upsert({
    where: {
      projectId_userId: {
        projectId: project.id,
        userId: viewerUser.id,
      },
    },
    update: { role: "VIEWER" },
    create: {
      projectId: project.id,
      userId: viewerUser.id,
      role: "VIEWER",
      invitedById: user.id,
    },
  });

  // 4. Seed project environments
  for (let i = 0; i < IDMS_PROJECT.environments.length; i++) {
    const env = IDMS_PROJECT.environments[i];
    const kind: EnvironmentKind =
      env.kind === "development" ? "DEVELOPMENT" : "PRODUCTION";
    await prisma.projectEnvironment.upsert({
      where: {
        projectId_kind_label: {
          projectId: project.id,
          kind,
          label: env.label,
        },
      },
      update: {
        url: env.url,
        sortOrder: i,
      },
      create: {
        projectId: project.id,
        label: env.label,
        kind,
        url: env.url,
        sortOrder: i,
      },
    });
  }

  // 5. Seed initial documents (SSOT Markdown + version timeline nodes)
  const fdDocIdByVersion = new Map<string, string>();
  const tdDocIdByVersion = new Map<string, string>();

  const fdTimelineMeta = [
    {
      version: "v1.0",
      filename: "FD_IDMS_Productive_v1.0.md",
      title: "Productive Baseline",
      isoDate: "2026-05-21",
      sourcePdf: "FD_IDMS_Productive_v1.0.pdf",
      status: "READY" as const,
      timelineOrder: 1,
      markdown:
        "# Functional Design (FD) — Productive Baseline\n\nBaseline awal IDMS sebelum penyesuaian Phase 1 dan MVP2.",
    },
    {
      version: "v1.1",
      filename: "FD_IDMS_Phase1_v1.1.md",
      title: "IDMS Phase 1",
      isoDate: "2026-10-20",
      sourcePdf: "FD_IDMS_Phase1.pdf",
      status: "READY" as const,
      timelineOrder: 2,
      markdown:
        IDMS_DOCUMENTS.find((d) => d.filename === "FD_IDMS_Phase1_v1.1.md")
          ?.markdown ?? "",
    },
    {
      version: "v2.0",
      filename: "FD_IDMS_MVP2_v2.0.md",
      title: "IDMS MVP2",
      isoDate: "2026-12-07",
      sourcePdf: "FD_IDMS_MVP2.pdf",
      status: "READY" as const,
      timelineOrder: 3,
      markdown:
        IDMS_DOCUMENTS.find((d) => d.filename === "FD_IDMS_MVP2_v2.0.md")
          ?.markdown ?? "",
    },
    {
      version: "v2.1",
      filename: "CR_SK_Hmin_Draft.md",
      title: "CR Form Hmin",
      isoDate: "2026-12-14",
      sourcePdf: "CR_SK_Hmin_Draft.pdf",
      status: "DRAFT" as const,
      timelineOrder: 4,
      markdown:
        IDMS_DOCUMENTS.find((d) => d.filename === "CR_SK_Hmin_Draft.md")
          ?.markdown ?? "",
    },
    {
      version: "v2.2",
      filename: "CR_IDMS_Pindah_Antrian_v2.2.md",
      title: "Pindah Antrian",
      isoDate: "2026-12-19",
      sourcePdf: "CR_IDMS_Pindah_Antrian_v2.2.pdf",
      status: "READY" as const,
      timelineOrder: 5,
      markdown:
        "# Change Request — Pindah Antrian\n\nFitur pemindahan antrian (Transfer Queue) antar sales advisor dengan catatan alasan wajib untuk jejak audit.",
    },
  ];

  let prevFdId: string | null = null;
  for (const meta of fdTimelineMeta) {
    const doc: { id: string } = await prisma.document.upsert({
      where: {
        projectId_filename: {
          projectId: project.id,
          filename: meta.filename,
        },
      },
      update: {
        kind: "FD",
        title: meta.title,
        versionLabel: meta.version,
        timelineOrder: meta.timelineOrder,
        effectiveDate: new Date(meta.isoDate),
        sourcePdfName: meta.sourcePdf,
        markdownContent: meta.markdown,
        status: meta.status,
        conversionStatus: "SUCCEEDED",
        previousDocumentId: prevFdId,
      },
      create: {
        projectId: project.id,
        kind: "FD",
        filename: meta.filename,
        title: meta.title,
        versionLabel: meta.version,
        timelineOrder: meta.timelineOrder,
        effectiveDate: new Date(meta.isoDate),
        sourcePdfName: meta.sourcePdf,
        markdownContent: meta.markdown,
        status: meta.status,
        conversionStatus: "SUCCEEDED",
        previousDocumentId: prevFdId,
        uploadedById: user.id,
        approvedById: meta.status === "READY" ? user.id : null,
        approvedAt: meta.status === "READY" ? new Date(meta.isoDate) : null,
      },
    });
    fdDocIdByVersion.set(meta.version, doc.id);
    prevFdId = doc.id;
  }

  const tdTimelineMeta = [
    {
      version: "v1.0",
      filename: "TD_IDMS_Inventory_API_v1.0.md",
      title: "INVENTORY API",
      isoDate: "2026-06-21",
      sourcePdf: "TD_IDMS_Inventory_API_v1.0.pdf",
      status: "READY" as const,
      timelineOrder: 1,
      markdown:
        "# Technical Design (TD) — Inventory API v1.0\n\nKontrak API inventori awal (`POST /api/v1/idms/inventory`).",
    },
    {
      version: "v1.1",
      filename: "TD_IDMS_Phase1_v1.1.md",
      title: "IDMS Phase 1",
      isoDate: "2026-10-20",
      sourcePdf: "TD_IDMS_Phase1_v1.1.pdf",
      status: "READY" as const,
      timelineOrder: 2,
      markdown:
        "# Technical Design (TD) — IDMS Phase 1\n\nSpesifikasi endpoint submit inventori v1 dan single-tier BM callback.",
    },
    {
      version: "v2.0",
      filename: "TD_IDMS_MVP2_v2.0.md",
      title: "IDMS MVP2",
      isoDate: "2026-12-07",
      sourcePdf: "TD_IDMS_MVP2.pdf",
      status: "READY" as const,
      timelineOrder: 3,
      markdown:
        IDMS_DOCUMENTS.find((d) => d.filename === "TD_IDMS_MVP2_v2.0.md")
          ?.markdown ?? "",
    },
    {
      version: "v2.1",
      filename: "TD_IDMS_SK_Payload_v2.1.md",
      title: "SK IDMS Payload",
      isoDate: "2026-12-14",
      sourcePdf: "TD_IDMS_SK_Payload_v2.1.pdf",
      status: "READY" as const,
      timelineOrder: 4,
      markdown:
        "# Technical Design (TD) — SK IDMS Payload\n\nPenambahan validasi presisi desimal `hmin_amount` (Decimal 15,2).",
    },
    {
      version: "v2.2",
      filename: "TD_IDMS_Queue_Endpoint_v2.2.md",
      title: "Queue Endpoint",
      isoDate: "2026-12-19",
      sourcePdf: "TD_IDMS_Queue_Endpoint_v2.2.pdf",
      status: "READY" as const,
      timelineOrder: 5,
      markdown:
        "# Technical Design (TD) — Queue Endpoint\n\nPenambahan query param `?notify` dan webhook SLA pada endpoint `POST /api/v2/idms/queue/transfer`.",
    },
  ];

  let prevTdId: string | null = null;
  for (const meta of tdTimelineMeta) {
    const relatedFdId = fdDocIdByVersion.get(meta.version) ?? null;
    const doc: { id: string } = await prisma.document.upsert({
      where: {
        projectId_filename: {
          projectId: project.id,
          filename: meta.filename,
        },
      },
      update: {
        kind: "TD",
        title: meta.title,
        versionLabel: meta.version,
        timelineOrder: meta.timelineOrder,
        effectiveDate: new Date(meta.isoDate),
        sourcePdfName: meta.sourcePdf,
        markdownContent: meta.markdown,
        status: meta.status,
        conversionStatus: "SUCCEEDED",
        previousDocumentId: prevTdId,
        relatedFdId,
      },
      create: {
        projectId: project.id,
        kind: "TD",
        filename: meta.filename,
        title: meta.title,
        versionLabel: meta.version,
        timelineOrder: meta.timelineOrder,
        effectiveDate: new Date(meta.isoDate),
        sourcePdfName: meta.sourcePdf,
        markdownContent: meta.markdown,
        status: meta.status,
        conversionStatus: "SUCCEEDED",
        previousDocumentId: prevTdId,
        relatedFdId,
        uploadedById: user.id,
        approvedById: user.id,
        approvedAt: new Date(meta.isoDate),
      },
    });
    tdDocIdByVersion.set(meta.version, doc.id);
    prevTdId = doc.id;
  }

  // 6. Seed AI sync run audit & current project summary
  const existingSummary = await prisma.projectSummary.findFirst({
    where: { projectId: project.id, isCurrent: true },
  });

  const seedRun = await prisma.aiSyncRun.create({
    data: {
      projectId: project.id,
      targetType: "SUMMARY",
      provider: "9router",
      model: "seed-bootstrap",
      status: "SUCCEEDED",
      inputDocumentIds: [
        fdDocIdByVersion.get("v2.0"),
        tdDocIdByVersion.get("v2.0"),
      ].filter(Boolean) as string[],
      triggeredById: user.id,
      startedAt: new Date(),
      finishedAt: new Date(),
    },
  });

  if (!existingSummary) {
    await prisma.projectSummary.create({
      data: {
        projectId: project.id,
        aiSyncRunId: seedRun.id,
        contentMd: IDMS_PROJECT.summaryParagraphs.join("\n\n"),
        isCurrent: true,
      },
    });
  }

  // 7. Seed Business Rules
  const fdV2Id = fdDocIdByVersion.get("v2.0") ?? null;
  const tdV2Id = tdDocIdByVersion.get("v2.0") ?? null;

  for (let i = 0; i < IDMS_BUSINESS_RULES.length; i++) {
    const rule = IDMS_BUSINESS_RULES[i];
    await prisma.businessRule.upsert({
      where: {
        projectId_ruleCode: {
          projectId: project.id,
          ruleCode: rule.id,
        },
      },
      update: {
        menu: rule.menu,
        description: rule.description,
        message: rule.message,
        sourceDocumentId: fdV2Id,
        sortOrder: i,
      },
      create: {
        projectId: project.id,
        sourceDocumentId: fdV2Id,
        ruleCode: rule.id,
        menu: rule.menu,
        description: rule.description,
        message: rule.message,
        sortOrder: i,
      },
    });
  }

  // 8. Seed API Endpoints & unified Headers / Query / Body fields
  for (let i = 0; i < IDMS_API_ENDPOINTS.length; i++) {
    const ep = IDMS_API_ENDPOINTS[i];
    const parsedMockJson = JSON.parse(ep.mockBodyJson);

    const endpoint = await prisma.apiEndpoint.upsert({
      where: {
        projectId_method_path: {
          projectId: project.id,
          method: ep.method as HttpMethod,
          path: ep.path,
        },
      },
      update: {
        serviceName: ep.service,
        description: ep.description,
        changeBadge: mapChangeTag(ep.badge),
        breakingNote: ep.breakingNote ?? null,
        mockBodyJson: parsedMockJson,
        sourceDocumentId: tdV2Id,
        sortOrder: i,
      },
      create: {
        projectId: project.id,
        sourceDocumentId: tdV2Id,
        serviceName: ep.service,
        method: ep.method as HttpMethod,
        path: ep.path,
        description: ep.description,
        changeBadge: mapChangeTag(ep.badge),
        breakingNote: ep.breakingNote ?? null,
        mockBodyJson: parsedMockJson,
        sortOrder: i,
      },
    });

    await prisma.apiEndpointField.deleteMany({
      where: { endpointId: endpoint.id },
    });

    const fieldsData: Array<{
      endpointId: string;
      location: EndpointFieldLocation;
      name: string;
      dataType: string;
      isRequired: boolean;
      description: string;
      example: string | null;
      versionHistory: string | null;
      changeTag: ChangeTag;
      sortOrder: number;
    }> = [
      ...ep.headers.map((h, idx) => ({
        endpointId: endpoint.id,
        location: "HEADER" as const,
        name: h.name,
        dataType: h.type,
        isRequired: h.required,
        description: h.description,
        example: h.example ?? null,
        versionHistory: null,
        changeTag: "NONE" as const,
        sortOrder: idx,
      })),
      ...ep.queryParams.map((q, idx) => ({
        endpointId: endpoint.id,
        location: "QUERY" as const,
        name: q.name,
        dataType: q.type,
        isRequired: q.required,
        description: q.description,
        example: q.example ?? null,
        versionHistory: null,
        changeTag: "NONE" as const,
        sortOrder: idx,
      })),
      ...ep.body.map((b, idx) => ({
        endpointId: endpoint.id,
        location: "BODY" as const,
        name: b.name,
        dataType: b.type,
        isRequired: b.mandatory,
        description: b.description,
        example: null,
        versionHistory: b.versionHistory,
        changeTag: mapChangeTag(b.tag),
        sortOrder: idx,
      })),
    ];

    if (fieldsData.length > 0) {
      await prisma.apiEndpointField.createMany({ data: fieldsData });
    }
  }

  // 9. Seed cached document comparisons for FD & TD
  await seedDatasetComparisons(project.id, FD_VERSION_DATASET, fdDocIdByVersion, seedRun.id);
  await seedDatasetComparisons(project.id, TD_VERSION_DATASET, tdDocIdByVersion, seedRun.id);

  console.log(
    `Seeded IDMS successfully: user=${user.email}, project=${project.code}, FD=${fdDocIdByVersion.size}, TD=${tdDocIdByVersion.size}, rules=${IDMS_BUSINESS_RULES.length}, endpoints=${IDMS_API_ENDPOINTS.length}`
  );
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
