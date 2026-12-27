import type {
  ApiEndpoint,
  BusinessRule,
  DocumentItem,
  MiniVersionGroup,
  ProjectInfo,
  UserProfile,
  VersionDataset,
} from "@/types/centrion";

export const MOCK_USER: UserProfile = {
  name: "Jati Sri Pamungkas",
  role: "System Analyst",
  email: "jati.pamungkas@centrion.local",
  avatarUrl: "/images/avatar-user.webp",
};

export const IDMS_PROJECT: ProjectInfo = {
  id: "idms",
  code: "IDMS",
  name: "Inventory & Dealer Management System",
  updatedAgo: "Updated 2 days ago",
  summaryParagraphs: [
    "IDMS (Inventory & Dealer Management System) consolidates dealer stock monitoring, delivery order (DO) tracking, and bucket approval workflows into a single reference powered by converted FD and TD Markdown documents. The MVP2 baseline introduces a breaking transition from single-tier Branch Manager approval to two-tier approval (Branch Manager → Area Manager) to strengthen governance on high-value unit releases.",
    "Two Change Requests are merged into the active baseline: CR SK IDMS adds a mandatory minimum threshold amount (Hmin > 0) during submission, while CR Pindah Antrian enables Supervisors to transfer pending queue items across sales advisors with a required reason note. Alongside these functional updates, the Technical Design promotes /api/v2/idms/* endpoints, enforces npwp_number as mandatory, and documents Aging Days tracking on Data DO monitoring tables.",
  ],
  environments: [
    {
      id: "dev",
      label: "Development",
      url: "https://idms-dev.com",
      kind: "development",
    },
    {
      id: "prod",
      label: "Production",
      url: "https://idms.com",
      kind: "production",
    },
  ],
};

export const IDMS_BUSINESS_RULES: BusinessRule[] = [
  {
    id: "FD_001",
    menu: "Login",
    description: "Menu untuk menampilkan login internal IDMS dengan autentikasi akun aktif.",
    message: "Password minimal 8 karakter (kombinasi huruf, angka, dan simbol).",
  },
  {
    id: "FD_161",
    menu: "Approval",
    description: "Menu untuk menampilkan bucket approval dengan skema two-tier (BM → AM).",
    message: "Dokumen menunggu persetujuan Area Manager setelah approval Branch Manager.",
  },
  {
    id: "FD_002",
    menu: "Inventory Monitoring",
    description: "Menu untuk menampilkan rincian total stock real-time per cabang dealer.",
    message: "Stok dikelompokkan berdasarkan status Available, Booked, dan Hold.",
  },
  {
    id: "FD_003",
    menu: "Inventory Monitoring",
    description: "Menu untuk menampilkan tabel monitoring Data DO beserta kolom Aging Days.",
    message: "Aging Days dihitung otomatis sejak tanggal penerbitan DO hingga hari ini.",
  },
  {
    id: "FD_004",
    menu: "Inventory Monitoring",
    description: "Menu untuk menampilkan data takeout unit yang dibatalkan atau ditarik.",
    message: "Alasan takeout wajib diisi sebelum pengajuan dapat dikirim.",
  },
  {
    id: "CR_001",
    menu: "CR SK IDMS",
    description: "Penambahan input amount nilai Hmin pada form pengajuan SK IDMS.",
    message: "Nilai Hmin wajib berupa angka desimal lebih besar dari 0.",
  },
  {
    id: "CR_002",
    menu: "Pindah Antrian",
    description: "Fitur Supervisor untuk memindahkan item antrian antar sales advisor.",
    message: "Catatan alasan pemindahan wajib dicantumkan untuk jejak audit.",
  },
];

export const IDMS_API_ENDPOINTS: ApiEndpoint[] = [
  {
    id: "post-loans-apply",
    service: "loan-origination-svc (v2.0)",
    method: "POST",
    path: "/api/v2/loans/apply",
    description: "Submit loan application with auto-decisioning & scoring flow",
    badge: "Breaking Change",
    breakingNote: "BREAKING CHANGE: path v1 deprecated",
    headers: [
      {
        name: "Authorization",
        type: "String",
        required: true,
        description: "Bearer JWT access token (OAuth2 scope: loans:write)",
        example: "Bearer eyJhbGciOiJSUzI1NiIs...",
      },
      {
        name: "Content-Type",
        type: "String",
        required: true,
        description: "Request media type",
        example: "application/json",
      },
      {
        name: "X-Idempotency-Key",
        type: "UUID",
        required: true,
        description: "Mandatory in v2.0 to prevent duplicate scoring charges",
        example: "c7a1f310-7b2e-4f88-9d21-5e1422f981aa",
      },
      {
        name: "X-Request-ID",
        type: "UUID",
        required: true,
        description: "End-to-end distributed trace ID",
        example: "9d20e4a1-118b-4d0e-a76f-001122334455",
      },
      {
        name: "X-Client-Version",
        type: "String",
        required: false,
        description: "Mobile/Web client semver for telemetry",
        example: "mobile-app/3.4.0",
      },
    ],
    queryParams: [
      {
        name: "?channel",
        type: "String (Enum)",
        required: false,
        description: "Origination channel (mobile_ios | mobile_android | partner_api)",
        example: "?channel=mobile_android",
      },
      {
        name: "?auto_approve",
        type: "Boolean",
        required: false,
        description: "Enable FAST_TRACK_APPROVAL when score >= 750 & price < 150jt (BR-03)",
        example: "?auto_approve=true",
      },
      {
        name: "?locale",
        type: "String",
        required: false,
        description: "Localized validation error message language (id-ID | en-US)",
        example: "?locale=id-ID",
      },
    ],
    body: [
      {
        name: "ktp_number",
        type: "String(16)",
        mandatory: true,
        description: "NIK Nasabah",
        versionHistory: "v1.0",
      },
      {
        name: "npwp_number",
        type: "String(16)",
        mandatory: true,
        description: "BREAKING: Berubah jadi Mandatory",
        versionHistory: "v1.1 Optional → v2.0 Mandatory (BREAKING)",
        tag: "Breaking",
      },
      {
        name: "full_name",
        type: "String(100)",
        mandatory: true,
        description: "Nama lengkap sesuai KTP",
        versionHistory: "v1.0",
      },
      {
        name: "monthly_income",
        type: "Integer",
        mandatory: true,
        description: "Min 5.000.000",
        versionHistory: "v1.1 (Min 5.000.000)",
      },
      {
        name: "vehicle_price",
        type: "Integer",
        mandatory: true,
        description: "Harga OTR kendaraan",
        versionHistory: "v1.0",
      },
      {
        name: "tenor_months",
        type: "Integer",
        mandatory: true,
        description: "Enum: 12, 24, 36, 48, 60",
        versionHistory: "v1.1 (Enum 12..60)",
      },
      {
        name: "is_existing_customer",
        type: "Boolean",
        mandatory: true,
        description: "Penentu DP",
        versionHistory: "v1.1",
      },
      {
        name: "credit_score_ref_id",
        type: "UUID",
        mandatory: true,
        description: "NEW — ID referensi dari Scoring Engine",
        versionHistory: "Added in v2.0 (Mandatory)",
        tag: "New",
      },
    ],
    mockBodyJson: `{
  "ktp_number": "3201234567890001",
  "npwp_number": "0912345678901000",
  "full_name": "Budi Santoso",
  "monthly_income": 8500000,
  "vehicle_price": 140000000,
  "tenor_months": 48,
  "is_existing_customer": true,
  "credit_score_ref_id": "550e8400-e29b-41d4-a716-446655440000"
}`,
  },
  {
    id: "post-idms-inventory-submit",
    service: "idms-core-svc (v2.0)",
    method: "POST",
    path: "/api/v2/idms/inventory/submit",
    description: "Submit dealer inventory & SK IDMS approval payload (path v1 deprecated)",
    badge: "Breaking Change",
    breakingNote: "BREAKING CHANGE: /api/v1/idms/inventory/submit deprecated",
    headers: [
      {
        name: "Authorization",
        type: "String",
        required: true,
        description: "Bearer JWT access token (OAuth2 scope: idms:write)",
        example: "Bearer eyJhbGciOiJSUzI1NiIs...",
      },
      {
        name: "Content-Type",
        type: "String",
        required: true,
        description: "Request media type",
        example: "application/json",
      },
      {
        name: "X-Request-ID",
        type: "UUID",
        required: true,
        description: "Distributed correlation ID for approval callback tracing",
        example: "3fa85f64-5717-4562-b3fc-2c963f66afa6",
      },
    ],
    queryParams: [
      {
        name: "?branch_code",
        type: "String",
        required: true,
        description: "Dealer branch code triggering the submission",
        example: "?branch_code=JKT-014",
      },
    ],
    body: [
      {
        name: "hmin_amount",
        type: "Decimal(15,2)",
        mandatory: true,
        description: "Threshold amount Hmin (must be > 0)",
        versionHistory: "Added in v2.0 (CR SK IDMS)",
        tag: "New",
      },
      {
        name: "npwp_number",
        type: "String(16)",
        mandatory: true,
        description: "NPWP wajib di seluruh submission v2.0",
        versionHistory: "v1.1 Optional → v2.0 Mandatory (BREAKING)",
        tag: "Breaking",
      },
      {
        name: "ktp_number",
        type: "String(16)",
        mandatory: true,
        description: "Customer NIK",
        versionHistory: "v1.0",
      },
      {
        name: "approval_tier",
        type: "Enum[BM, AM]",
        mandatory: true,
        description: "Supports multi-tier approval callback (BM → AM)",
        versionHistory: "v1.1 [BM] → v2.0 [BM, AM]",
      },
    ],
    mockBodyJson: `{
  "hmin_amount": 12500000.00,
  "npwp_number": "0912345678901000",
  "ktp_number": "3201234567890001",
  "approval_tier": "AM"
}`,
  },
  {
    id: "post-idms-queue-transfer",
    service: "idms-queue-svc (v2.0)",
    method: "POST",
    path: "/api/v2/idms/queue/transfer",
    description: "Reassign pending queue item between sales advisors with reason note",
    badge: "New",
    headers: [
      {
        name: "Authorization",
        type: "String",
        required: true,
        description: "Bearer JWT access token (Supervisor role required)",
        example: "Bearer eyJhbGciOiJSUzI1NiIs...",
      },
      {
        name: "Content-Type",
        type: "String",
        required: true,
        description: "Request media type",
        example: "application/json",
      },
    ],
    queryParams: [
      {
        name: "?notify",
        type: "Boolean",
        required: false,
        description: "Send assignment notification to the target advisor",
        example: "?notify=true",
      },
    ],
    body: [
      {
        name: "queue_id",
        type: "UUID",
        mandatory: true,
        description: "Target pending queue item ID",
        versionHistory: "Added in v2.0",
        tag: "New",
      },
      {
        name: "from_advisor_id",
        type: "String(32)",
        mandatory: true,
        description: "Current assigned sales advisor identifier",
        versionHistory: "Added in v2.0",
        tag: "New",
      },
      {
        name: "to_advisor_id",
        type: "String(32)",
        mandatory: true,
        description: "Destination sales advisor identifier",
        versionHistory: "Added in v2.0",
        tag: "New",
      },
      {
        name: "reason_note",
        type: "String(255)",
        mandatory: true,
        description: "Mandatory audit reason note for transfer",
        versionHistory: "Added in v2.0",
        tag: "New",
      },
    ],
    mockBodyJson: `{
  "queue_id": "8e4f912a-32c0-4a1d-9b5e-771122334455",
  "from_advisor_id": "SA-0102",
  "to_advisor_id": "SA-0188",
  "reason_note": "Advisor sedang cuti; dialihkan ke PIC backup cabang."
}`,
  },
];

export const IDMS_MINI_VERSION_GROUPS: MiniVersionGroup[] = [
  {
    id: "fd",
    kind: "FD",
    label: "Functional Design (FD)",
    rows: [
      [
        {
          id: "fd-v1.0",
          title: "Productive...",
          description: "Initial baseline for the project...",
          date: "21 May 2026",
          href: "/versioning/fd",
        },
        {
          id: "fd-v2.0",
          title: "IDMS MVP2",
          description: "Initial baseline for the project...",
          date: "21 May 2026",
          href: "/versioning/fd",
        },
      ],
      [
        {
          id: "fd-cr-sk",
          title: "CR Form Project - SK IDMS",
          description: "Tambah fitur untuk input amount penambahan nilai Hmin.",
          date: "24 May 2026",
          href: "/versioning/fd",
        },
      ],
      [
        {
          id: "fd-cr-queue",
          title: "CR IDMS SK - Pindah Antrian",
          description: "Tambah fitur untuk pindahkan antrian.",
          date: "24 May 2026",
          href: "/versioning/fd",
        },
      ],
    ],
  },
  {
    id: "td",
    kind: "TD",
    label: "Technical Design (TD)",
    rows: [
      [
        {
          id: "td-v1.0",
          title: "INVENTORY...",
          description: "Setir Kanan bergerak...",
          date: "21 June 2026",
          href: "/versioning/td",
        },
        {
          id: "td-v1.1",
          title: "IDMS Phase 1...",
          description: "Mendeskripsikan spesifikasi...",
          date: "21 June 2026",
          href: "/versioning/td",
        },
      ],
      [
        {
          id: "td-cr-sk",
          title: "CR Form Project - SK IDMS",
          description: "Tambah fitur untuk input amount penambahan nilai Hmin.",
          date: "24 May 2026",
          href: "/versioning/td",
        },
      ],
    ],
  },
];

export const FD_VERSION_DATASET: VersionDataset = {
  kind: "FD",
  title: "Document Version",
  subtitle: "Compare Functional Design (FD) revisions, business rules, and screen behaviors across IDMS versions.",
  breadcrumbLabel: "Functional Design",
  sourceLabelPrefix: "FD",
  totalVersionCount: 12,
  defaultSourceId: "v1.1",
  defaultTargetId: "v2.0",
  versions: [
    { id: "v1.0", version: "v1.0", title: "Productive Baseline", date: "21 May 2026", isoDate: "2026-05-21" },
    { id: "v1.1", version: "v1.1", title: "IDMS Phase 1", date: "20 Oct 2026", isoDate: "2026-10-20" },
    { id: "v2.0", version: "v2.0", title: "IDMS MVP2", date: "07 Dec 2026", isoDate: "2026-12-07" },
    { id: "v2.1", version: "v2.1", title: "CR Form Hmin", date: "14 Dec 2026", isoDate: "2026-12-14" },
    { id: "v2.2", version: "v2.2", title: "Pindah Antrian", date: "19 Dec 2026", isoDate: "2026-12-19" },
  ],
  rows: [
    {
      id: "meta-baseline",
      category: "METADATA",
      field: "Document Baseline",
      statusByTarget: { "v2.0": "modified", "v2.1": "modified", "v2.2": "modified" },
      values: {
        "v1.0": "Productive Baseline — Core inventory & login scope",
        "v1.1": "IDMS Phase 1 — Initial baseline",
        "v2.0": "IDMS MVP2 — Updated with CR Form & Queue Flow",
        "v2.1": "IDMS MVP2.1 — Expanded Hmin validation notes",
        "v2.2": "IDMS MVP2.2 — Queue handover audit log rules",
      },
    },
    {
      id: "fd-001",
      category: "FD_001 • LOGIN",
      field: "Password Policy",
      values: {
        "v1.0": "Min 8 chars, combination of letters and numbers",
        "v1.1": "Min 8 chars, combination of letters, numbers, and symbols",
        "v2.0": "Min 8 chars, combination of letters, numbers, and symbols",
        "v2.1": "Min 8 chars, combination of letters, numbers, and symbols",
        "v2.2": "Min 8 chars, combination of letters, numbers, and symbols",
      },
    },
    {
      id: "fd-161",
      category: "FD_161 • APPROVAL",
      field: "Bucket Approval Flow",
      statusByTarget: { "v2.0": "breaking", "v2.1": "breaking", "v2.2": "breaking" },
      values: {
        "v1.0": "Single-tier approval by Branch Manager",
        "v1.1": "Single-tier approval by Branch Manager directly releases DO",
        "v2.0": "Two-tier approval required: Branch Manager → Area Manager (legacy single-tier deprecated)",
        "v2.1": "Two-tier approval required: Branch Manager → Area Manager (legacy single-tier deprecated)",
        "v2.2": "Two-tier approval required: Branch Manager → Area Manager + SLA escalation 24h",
      },
    },
    {
      id: "fd-002",
      category: "FD_002 • INVENTORY",
      field: "Monitoring Total Stock",
      values: {
        "v1.0": "Displays total stock count per region",
        "v1.1": "Displays aggregate total stock per dealer branch",
        "v2.0": "Displays real-time stock breakdown by status (Available, Booked, Hold)",
        "v2.1": "Displays real-time stock breakdown by status (Available, Booked, Hold)",
        "v2.2": "Displays real-time stock breakdown with filter by Aging Days",
      },
    },
    {
      id: "cr-hmin",
      category: "CR • SK IDMS",
      field: "Input Amount Nilai Hmin",
      emptyLabel: "— (Rule not present)",
      values: {
        "v1.0": null,
        "v1.1": null,
        "v2.0": "Added editable field for minimum threshold amount (Hmin) with mandatory validation > 0",
        "v2.1": "Editable Hmin field with mandatory validation > 0 and max 2 decimal precision",
        "v2.2": "Editable Hmin field with mandatory validation > 0 and max 2 decimal precision",
      },
    },
    {
      id: "cr-queue",
      category: "CR • PINDAH ANTRIAN",
      field: "Transfer Queue Action",
      emptyLabel: "— (Rule not present)",
      values: {
        "v1.0": null,
        "v1.1": null,
        "v2.0": "Allowed Supervisor to reassign pending queue items between sales advisors with reason note",
        "v2.1": "Allowed Supervisor to reassign pending queue items between sales advisors with reason note",
        "v2.2": "Reassign pending queue items with reason note and push notification to destination advisor",
      },
    },
    {
      id: "fd-003",
      category: "FD_003 • DATA DO",
      field: "DO Table Columns",
      values: {
        "v1.0": "Columns: DO Number, Unit, Status",
        "v1.1": "Columns: DO Number, Unit, Customer, Status",
        "v2.0": "Columns: DO Number, Unit, Customer, Aging Days, Status",
        "v2.1": "Columns: DO Number, Unit, Customer, Aging Days, Status",
        "v2.2": "Columns: DO Number, Unit, Customer, Aging Days, Assigned Advisor, Status",
      },
    },
    {
      id: "fd-004",
      category: "FD_004 • TAKEOUT",
      field: "Takeout Validation",
      values: {
        "v1.0": "Optional reason before unit takeout submission",
        "v1.1": "Mandatory reason required before unit takeout submission",
        "v2.0": "Mandatory reason required before unit takeout submission",
        "v2.1": "Mandatory reason required before unit takeout submission",
        "v2.2": "Mandatory reason required before unit takeout submission",
      },
    },
  ],
};

export const TD_VERSION_DATASET: VersionDataset = {
  kind: "TD",
  title: "Document Version",
  subtitle: "Compare Technical Document (TD) revisions, API endpoints, payloads, and linked FD metadata across versions.",
  breadcrumbLabel: "Technical Document",
  sourceLabelPrefix: "TD",
  totalVersionCount: 12,
  defaultSourceId: "v1.1",
  defaultTargetId: "v2.0",
  versions: [
    { id: "v1.0", version: "v1.0", title: "INVENTORY API", date: "21 Jun 2026", isoDate: "2026-06-21" },
    { id: "v1.1", version: "v1.1", title: "IDMS Phase 1", date: "20 Oct 2026", isoDate: "2026-10-20" },
    { id: "v2.0", version: "v2.0", title: "IDMS MVP2", date: "07 Dec 2026", isoDate: "2026-12-07" },
    { id: "v2.1", version: "v2.1", title: "SK IDMS Payload", date: "14 Dec 2026", isoDate: "2026-12-14" },
    { id: "v2.2", version: "v2.2", title: "Queue Endpoint", date: "19 Dec 2026", isoDate: "2026-12-19" },
  ],
  rows: [
    {
      id: "meta-related-fd",
      category: "METADATA",
      field: "Related FD",
      values: {
        "v1.0": "FD v1.0 (Productive Baseline)",
        "v1.1": "FD v1.1 (IDMS Phase 1)",
        "v2.0": "FD v2.0 (IDMS MVP2)",
        "v2.1": "FD v2.1 (CR Form Hmin)",
        "v2.2": "FD v2.2 (Pindah Antrian)",
      },
    },
    {
      id: "td-inventory-submit",
      category: "1. ENDPOINTS",
      field: "Inventory Submit API",
      emptyLabel: "— (Endpoint not present)",
      statusByTarget: { "v2.0": "breaking", "v2.1": "breaking", "v2.2": "breaking" },
      values: {
        "v1.0": "POST /api/v1/idms/inventory",
        "v1.1": "POST /api/v1/idms/inventory/submit",
        "v2.0": "POST /api/v2/idms/inventory/submit (BREAKING: path v1 deprecated)",
        "v2.1": "POST /api/v2/idms/inventory/submit (BREAKING: path v1 deprecated)",
        "v2.2": "POST /api/v2/idms/inventory/submit (BREAKING: path v1 deprecated)",
      },
    },
    {
      id: "td-queue-transfer",
      category: "1. ENDPOINTS",
      field: "Queue Transfer API",
      emptyLabel: "— (Endpoint not present)",
      values: {
        "v1.0": null,
        "v1.1": null,
        "v2.0": "POST /api/v2/idms/queue/transfer — Reassign queue item between advisors",
        "v2.1": "POST /api/v2/idms/queue/transfer — Reassign queue item between advisors",
        "v2.2": "POST /api/v2/idms/queue/transfer — Adds ?notify boolean query param",
      },
    },
    {
      id: "td-hmin-amount",
      category: "2. REQUEST PAYLOAD",
      field: "hmin_amount",
      emptyLabel: "— (Field not present)",
      values: {
        "v1.0": null,
        "v1.1": null,
        "v2.0": "Decimal(15,2) | Mandatory: Yes | Min > 0 | Threshold amount Hmin",
        "v2.1": "Decimal(15,2) | Mandatory: Yes | Min > 0 | Max 2 decimals",
        "v2.2": "Decimal(15,2) | Mandatory: Yes | Min > 0 | Max 2 decimals",
      },
    },
    {
      id: "td-npwp-number",
      category: "2. REQUEST PAYLOAD",
      field: "npwp_number",
      statusByTarget: { "v2.0": "breaking", "v2.1": "breaking", "v2.2": "breaking" },
      values: {
        "v1.0": "String(15) | Mandatory: No | Legacy format",
        "v1.1": "String(16) | Mandatory: No | Optional if unit price ≤ 50jt",
        "v2.0": "String(16) | Mandatory: Yes | BREAKING: Required on all submissions",
        "v2.1": "String(16) | Mandatory: Yes | BREAKING: Required on all submissions",
        "v2.2": "String(16) | Mandatory: Yes | BREAKING: Required on all submissions",
      },
    },
    {
      id: "td-ktp-number",
      category: "2. REQUEST PAYLOAD",
      field: "ktp_number",
      values: {
        "v1.0": "String(16) | Mandatory: Yes | Customer NIK",
        "v1.1": "String(16) | Mandatory: Yes | Customer NIK",
        "v2.0": "String(16) | Mandatory: Yes | Customer NIK",
        "v2.1": "String(16) | Mandatory: Yes | Customer NIK",
        "v2.2": "String(16) | Mandatory: Yes | Customer NIK",
      },
    },
    {
      id: "td-approval-tier",
      category: "2. REQUEST PAYLOAD",
      field: "approval_tier",
      values: {
        "v1.0": "Enum: [BM] | Single-tier approval",
        "v1.1": "Enum: [BM] | Single-tier approval",
        "v2.0": "Enum: [BM, AM] | Supports multi-tier approval callback",
        "v2.1": "Enum: [BM, AM] | Supports multi-tier approval callback",
        "v2.2": "Enum: [BM, AM] | Multi-tier callback + SLA webhook",
      },
    },
    {
      id: "td-stock-id",
      category: "3. RESPONSE SCHEMA",
      field: "stock_id",
      values: {
        "v1.0": "UUID | Unique inventory identifier",
        "v1.1": "UUID | Unique inventory identifier",
        "v2.0": "UUID | Unique inventory identifier",
        "v2.1": "UUID | Unique inventory identifier",
        "v2.2": "UUID | Unique inventory identifier",
      },
    },
  ],
};

export const IDMS_DOCUMENTS: DocumentItem[] = [
  {
    id: "fd-idms-mvp2-v2",
    filename: "FD_IDMS_MVP2_v2.0.md",
    kind: "FD",
    versionLabel: "v2.0",
    status: "Ready",
    sourcePdf: "FD_IDMS_MVP2.pdf",
    dateLabel: "07 Desember 2026",
    title: "Functional Design (FD) — IDMS MVP2",
    markdown: `# Functional Design (FD) — IDMS MVP2

Dokumen ini mendeskripsikan pembaruan fungsional untuk sistem IDMS MVP2, mencakup perubahan alur persetujuan bertingkat (Branch Manager → Area Manager), monitoring stok real-time, serta penambahan CR input nilai Hmin dan pemindahan antrian.

| Atribut | Detail Spesifikasi |
| --- | --- |
| Nama Proyek | IDMS (Inventory & Dealer Management System) |
| Tipe Dokumen | Functional Design (FD) — Hasil konversi PDF → Markdown |
| Approval Flow | Two-tier approval: Branch Manager → Area Manager |
| Owner / PIC | Jati Sri Pamungkas (System Analyst) |
| Status | Ready for Version Comparison (v1.1 → v2.0) |

## 2. Ruang Lingkup Perubahan (In-Scope)

- Penambahan field input amount nilai Hmin pada form CR SK IDMS dengan validasi wajib > 0.
- Fitur pemindahan antrian (Transfer Queue) oleh Supervisor dengan catatan alasan wajib.
- Penambahan kolom Aging Days pada tabel monitoring Data DO.
- Perubahan alur persetujuan bucket dari single-tier menjadi two-tier approval.`,
  },
  {
    id: "fd-idms-phase1-v1.1",
    filename: "FD_IDMS_Phase1_v1.1.md",
    kind: "FD",
    versionLabel: "v1.1",
    status: "Ready",
    sourcePdf: "FD_IDMS_Phase1.pdf",
    dateLabel: "20 Oktober 2026",
    title: "Functional Design (FD) — IDMS Phase 1",
    markdown: `# Functional Design (FD) — IDMS Phase 1

Baseline fungsional awal IDMS sebelum penambahan Change Request MVP2. Fokus pada login internal, monitoring total stok cabang, dan single-tier bucket approval oleh Branch Manager.

| Atribut | Detail Spesifikasi |
| --- | --- |
| Nama Proyek | IDMS (Inventory & Dealer Management System) |
| Tipe Dokumen | Functional Design (FD) — Baseline v1.1 |
| Approval Flow | Single-tier approval: Branch Manager |
| Owner / PIC | Jati Sri Pamungkas (System Analyst) |
| Status | Ready (Archived Baseline) |

## 2. Cakupan Modul Phase 1

- Autentikasi internal dengan kebijakan password minimal 8 karakter (huruf, angka, simbol).
- Monitoring total stok agregat per cabang dealer.
- Tabel monitoring Data DO dengan kolom: DO Number, Unit, Customer, Status.
- Validasi alasan wajib sebelum pengajuan unit takeout.`,
  },
  {
    id: "td-idms-mvp2-v2",
    filename: "TD_IDMS_MVP2_v2.0.md",
    kind: "TD",
    versionLabel: "v2.0",
    status: "Ready",
    sourcePdf: "TD_IDMS_MVP2.pdf",
    dateLabel: "07 Desember 2026",
    title: "Technical Design (TD) — IDMS MVP2",
    markdown: `# Technical Design (TD) — IDMS MVP2

Spesifikasi teknis dan kontrak API untuk IDMS MVP2 yang menjadi rujukan endpoint registry, validasi payload, serta kompatibilitas lintas versi.

| Atribut | Detail Spesifikasi |
| --- | --- |
| Related FD | FD_IDMS_MVP2_v2.0.md |
| Base Service | idms-core-svc (v2.0) / idms-queue-svc (v2.0) |
| Breaking Path | /api/v1/idms/inventory/submit deprecated → /api/v2/idms/inventory/submit |
| Payload Highlight | hmin_amount (NEW), npwp_number (BREAKING mandatory), approval_tier [BM, AM] |
| Status | Ready for Version Comparison (v1.1 → v2.0) |

## 2. Ringkasan Endpoint Utama

- POST /api/v2/loans/apply — Pengajuan kredit dengan auto-decisioning & scoring flow.
- POST /api/v2/idms/inventory/submit — Submit inventori & callback multi-tier approval.
- POST /api/v2/idms/queue/transfer — Pemindahan antrian antar sales advisor oleh Supervisor.`,
  },
  {
    id: "cr-sk-hmin-draft",
    filename: "CR_SK_Hmin_Draft.md",
    kind: "FD",
    versionLabel: "CR",
    status: "Draft",
    sourcePdf: "CR_SK_Hmin_Draft.pdf",
    dateLabel: "14 Desember 2026",
    title: "Change Request — Input Amount Nilai Hmin",
    markdown: `# Change Request — Input Amount Nilai Hmin

Dokumen draft hasil konversi PDF untuk permintaan penambahan field input amount nilai Hmin pada form CR SK IDMS.

| Atribut | Detail Spesifikasi |
| --- | --- |
| Tipe Dokumen | Functional Design (FD) — Change Request Draft |
| Target Rilis | IDMS MVP2.1 |
| Field Baru | hmin_amount (Decimal 15,2) |
| Status | Draft — Menunggu review System Analyst |

## 2. Aturan Validasi Sementara

- Nilai Hmin wajib diisi dan bernilai lebih besar dari 0.
- Format mata uang ditampilkan dengan pemisah ribuan sesuai locale id-ID.
- Jika nilai tidak valid, tombol submit dinonaktifkan dan pesan error ditampilkan di bawah field.`,
  },
];
