import { NextResponse } from "next/server";
import { getCurrentSessionUser } from "@/lib/auth";
import {
  convertPdfToMarkdown,
  hasPdfMagicHeader,
} from "@/lib/pdf-to-markdown";
import { prisma } from "@/lib/prisma";
import { hasProjectPermission } from "@/lib/rbac";

const MAX_PDF_BYTES = 15 * 1024 * 1024; // 15 MB

export async function POST(request: Request) {
  const user = await getCurrentSessionUser();
  if (!user) {
    return NextResponse.json(
      { error: "Silakan login terlebih dahulu." },
      { status: 401 }
    );
  }

  if (user.role !== "ADMIN") {
    const membership = await prisma.projectMember.findFirst({
      where: {
        userId: user.id,
        project: { status: "ACTIVE" },
      },
      orderBy: { joinedAt: "asc" },
      select: { role: true },
    });

    if (
      !membership ||
      !hasProjectPermission(user.role, membership.role, "document:upload")
    ) {
      return NextResponse.json(
        { error: "Role Anda tidak memiliki izin untuk mengonversi dokumen." },
        { status: 403 }
      );
    }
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
    return NextResponse.json(
      { error: "File PDF kosong." },
      { status: 400 }
    );
  }

  if (file.size > MAX_PDF_BYTES) {
    return NextResponse.json(
      { error: "Ukuran file PDF melebihi batas 15 MB." },
      { status: 413 }
    );
  }

  const nameLooksPdf = file.name.toLowerCase().endsWith(".pdf");
  const mimeLooksPdf =
    !file.type || file.type === "application/pdf" || file.type === "application/x-pdf";

  const arrayBuffer = await file.arrayBuffer();
  const pdfBytes = new Uint8Array(arrayBuffer);

  if ((!nameLooksPdf && !mimeLooksPdf) || !hasPdfMagicHeader(pdfBytes)) {
    return NextResponse.json(
      { error: "File yang diunggah bukan PDF yang valid." },
      { status: 400 }
    );
  }

  const rawVersion = formData.get("versionLabel");
  const versionLabel = typeof rawVersion === "string" ? rawVersion.trim() : "";
  const rawKind = formData.get("kind");
  const docType = rawKind === "TD" ? "TD" : "FD";

  try {
    const result = await convertPdfToMarkdown(pdfBytes, {
      sourceFilename: file.name,
      docType,
      versionLabel: versionLabel || undefined,
    });

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Gagal mengonversi PDF ke Markdown.";
    return NextResponse.json({ error: message }, { status: 422 });
  }
}
