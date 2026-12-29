import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { getActiveProjectContext, getCurrentSessionUser } from "@/lib/auth";
import { isUuid, mapDocumentRowToItem } from "@/lib/document-helpers";
import {
  convertPdfToMarkdown,
  hasPdfMagicHeader,
} from "@/lib/pdf-to-markdown";
import { prisma } from "@/lib/prisma";
import { hasProjectPermission } from "@/lib/rbac";

const MAX_PDF_BYTES = 15 * 1024 * 1024; // 15 MB

function buildIndexedFilename(baseFilename: string, index: number): string {
  const dotIdx = baseFilename.lastIndexOf(".");
  const stem = dotIdx > 0 ? baseFilename.slice(0, dotIdx) : baseFilename;
  const ext = dotIdx > 0 ? baseFilename.slice(dotIdx) : ".md";
  const suffix = `-${index}`;
  const maxStemLen = Math.max(1, 255 - ext.length - suffix.length);
  return `${stem.slice(0, maxStemLen)}${suffix}${ext}`;
}

async function resolveUniqueFilename(
  projectId: string,
  desiredFilename: string
): Promise<string> {
  const safeBase = desiredFilename.slice(0, 255);
  const dotIdx = safeBase.lastIndexOf(".");
  const stem = dotIdx > 0 ? safeBase.slice(0, dotIdx) : safeBase;

  const existing = await prisma.document.findMany({
    where: {
      projectId,
      filename: {
        startsWith: stem.slice(0, 220),
      },
    },
    select: { filename: true },
  });

  const taken = new Set(existing.map((row) => row.filename.toLowerCase()));
  if (!taken.has(safeBase.toLowerCase())) {
    return safeBase;
  }

  for (let i = 2; i < 1000; i += 1) {
    const candidate = buildIndexedFilename(safeBase, i);
    if (!taken.has(candidate.toLowerCase())) {
      return candidate;
    }
  }

  return buildIndexedFilename(safeBase, Date.now());
}

export async function POST(request: Request) {
  const user = await getCurrentSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: "Silakan login terlebih dahulu." },
      { status: 401 }
    );
  }

  let projectContext;
  try {
    projectContext = await getActiveProjectContext(user);
  } catch (error) {
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Project aktif tidak ditemukan.",
      },
      { status: 403 }
    );
  }

  if (
    !hasProjectPermission(
      user.role,
      projectContext.projectRole,
      "document:upload"
    )
  ) {
    return NextResponse.json(
      { error: "Role Anda tidak memiliki izin untuk mengunggah dokumen." },
      { status: 403 }
    );
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Request harus berupa multipart/form-data." },
      { status: 400 }
    );
  }

  const file = formData.get("file");
  if (!(file instanceof File)) {
    return NextResponse.json(
      { error: "File PDF wajib dipilih." },
      { status: 400 }
    );
  }

  if (file.size === 0) {
    return NextResponse.json({ error: "File PDF kosong." }, { status: 400 });
  }

  if (file.size > MAX_PDF_BYTES) {
    return NextResponse.json(
      { error: "Ukuran file PDF melebihi batas 15 MB." },
      { status: 413 }
    );
  }

  const nameLooksPdf = file.name.toLowerCase().endsWith(".pdf");
  const mimeLooksPdf =
    !file.type ||
    file.type === "application/pdf" ||
    file.type === "application/x-pdf";

  const arrayBuffer = await file.arrayBuffer();
  const pdfBytes = new Uint8Array(arrayBuffer);

  if ((!nameLooksPdf && !mimeLooksPdf) || !hasPdfMagicHeader(pdfBytes)) {
    return NextResponse.json(
      { error: "File yang diunggah bukan PDF yang valid." },
      { status: 400 }
    );
  }

  const rawVersion = formData.get("versionLabel");
  const versionLabel = (
    typeof rawVersion === "string" ? rawVersion.trim() : ""
  ).slice(0, 50);
  const rawTitle = formData.get("title");
  const titleOverride = (
    typeof rawTitle === "string" ? rawTitle.trim() : ""
  ).slice(0, 255);
  const rawKind = formData.get("kind");
  const docType = rawKind === "TD" ? "TD" : "FD";
  const shouldSave = formData.get("save") !== "false";

  let result;
  try {
    result = await convertPdfToMarkdown(pdfBytes, {
      sourceFilename: file.name,
      docType,
      versionLabel: versionLabel || undefined,
    });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Gagal mengonversi PDF ke Markdown.";
    return NextResponse.json({ error: message }, { status: 422 });
  }

  if (!shouldSave) {
    return NextResponse.json({ ...result, saved: false }, { status: 200 });
  }

  try {
    const projectId = projectContext.project.id;
    const sha256 = createHash("sha256").update(pdfBytes).digest("hex");
    const uniqueFilename = await resolveUniqueFilename(
      projectId,
      result.filename
    );
    const latestDoc = await prisma.document.findFirst({
      where: { projectId, kind: docType },
      orderBy: [{ timelineOrder: "desc" }, { createdAt: "desc" }],
      select: { id: true, timelineOrder: true },
    });
    const rawRevisionMode = formData.get("revisionMode");
    const revisionMode =
      rawRevisionMode === "BASELINE" || rawRevisionMode === "INCREMENTAL"
        ? rawRevisionMode
        : latestDoc
          ? "INCREMENTAL"
          : "BASELINE";

    const hasParentParam = formData.has("previousDocumentId");
    const rawParentId = formData.get("previousDocumentId");
    let resolvedParentId: string | null = latestDoc?.id ?? null;
    if (hasParentParam) {
      const normalizedParent =
        typeof rawParentId === "string" ? rawParentId.trim() : "";
      if (!normalizedParent || normalizedParent === "none") {
        resolvedParentId = null;
      } else if (!isUuid(normalizedParent)) {
        return NextResponse.json(
          { error: "Parent version tidak valid." },
          { status: 400 }
        );
      } else {
        const parentDoc = await prisma.document.findFirst({
          where: { id: normalizedParent, projectId, kind: docType },
          select: { id: true },
        });
        if (!parentDoc) {
          return NextResponse.json(
            { error: "Parent version tidak ditemukan untuk tipe dokumen ini." },
            { status: 400 }
          );
        }
        resolvedParentId = parentDoc.id;
      }
    }

    const created = await prisma.document.create({
      data: {
        projectId,
        kind: docType,
        filename: uniqueFilename,
        title: (titleOverride || result.title || uniqueFilename).slice(0, 255),
        versionLabel: versionLabel || "v1.0",
        timelineOrder: (latestDoc?.timelineOrder ?? 0) + 1,
        effectiveDate: new Date(),
        sourcePdfName: file.name.slice(0, 255),
        sourcePdfSizeBytes: BigInt(file.size),
        sourcePdfSha256: sha256,
        markdownContent: result.markdown,
        status: "DRAFT",
        revisionMode,
        conversionStatus: "SUCCEEDED",
        previousDocumentId: resolvedParentId,
        uploadedById: user.id,
      },
    });

    revalidatePath("/documents");
    revalidatePath("/dashboard");
    revalidatePath("/versioning/fd");
    revalidatePath("/versioning/td");

    return NextResponse.json(
      {
        ...result,
        filename: created.filename,
        title: created.title,
        saved: true,
        document: mapDocumentRowToItem(created),
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Failed to save converted document:", error);
    return NextResponse.json(
      { error: "Konversi berhasil, tapi gagal menyimpan dokumen ke database." },
      { status: 500 }
    );
  }
}
