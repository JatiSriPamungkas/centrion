"use client";

import * as React from "react";
import {
  AlertCircle,
  FileText,
  FileUp,
  GitBranch,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import { suggestNextVersionLabel } from "@/lib/document-helpers";
import type {
  PdfConversionResult,
  PdfConversionStats,
} from "@/lib/pdf-to-markdown";
import { cn } from "@/lib/utils";
import type { DocumentItem, DocumentKind } from "@/types/centrion";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ParentVersionSelect } from "./ParentVersionSelect";

export interface ConvertedSavedPayload {
  doc: DocumentItem;
  stats: PdfConversionStats;
  warnings: string[];
}

interface UploadPdfDialogProps {
  open: boolean;
  documents: Pick<DocumentItem, "id" | "kind" | "versionLabel" | "title">[];
  onOpenChange: (open: boolean) => void;
  onCreate: (payload: ConvertedSavedPayload) => void;
}

interface ConvertApiSuccess extends PdfConversionResult {
  saved: boolean;
  document?: DocumentItem;
}

const MAX_FILE_BYTES = 15 * 1024 * 1024;

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function UploadPdfDialog({
  open,
  documents,
  onOpenChange,
  onCreate,
}: UploadPdfDialogProps) {
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = React.useState<File | null>(null);
  const [kind, setKind] = React.useState<DocumentKind>("FD");
  const [customVersionLabel, setCustomVersionLabel] = React.useState("");
  const [versionTouched, setVersionTouched] = React.useState(false);
  const [customParentId, setCustomParentId] = React.useState("none");
  const [parentTouched, setParentTouched] = React.useState(false);
  const [titleOverride, setTitleOverride] = React.useState("");
  const [dragging, setDragging] = React.useState(false);
  const [converting, setConverting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const sameKindDocs = React.useMemo(
    () => documents.filter((doc) => doc.kind === kind),
    [documents, kind]
  );

  const selectedParentId =
    parentTouched &&
    (customParentId === "none" ||
      sameKindDocs.some((doc) => doc.id === customParentId))
      ? customParentId
      : (sameKindDocs[0]?.id ?? "none");

  const versionLabel = versionTouched
    ? customVersionLabel
    : suggestNextVersionLabel(documents, kind);

  function resetState() {
    setSelectedFile(null);
    setTitleOverride("");
    setCustomVersionLabel("");
    setVersionTouched(false);
    setCustomParentId("none");
    setParentTouched(false);
    setError(null);
    setDragging(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function handleSelectFile(file: File | null) {
    setError(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setError("Hanya file .pdf yang didukung.");
      setSelectedFile(null);
      return;
    }
    if (file.size === 0) {
      setError("File PDF kosong.");
      setSelectedFile(null);
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError("Ukuran file PDF maksimal 15 MB.");
      setSelectedFile(null);
      return;
    }
    setSelectedFile(file);
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (converting) return;

    if (!selectedFile) {
      setError("Pilih file PDF terlebih dahulu.");
      return;
    }

    setConverting(true);
    setError(null);

    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("kind", kind);
      formData.append("versionLabel", versionLabel.trim() || "v1.0");
      formData.append("previousDocumentId", selectedParentId);
      if (titleOverride.trim()) {
        formData.append("title", titleOverride.trim());
      }
      formData.append("save", "true");

      const response = await fetch("/api/documents/convert", {
        method: "POST",
        body: formData,
      });

      const payload = (await response.json()) as
        | ConvertApiSuccess
        | { error?: string };

      if (!response.ok || !("document" in payload) || !payload.document) {
        const msg =
          "error" in payload && payload.error
            ? payload.error
            : "Gagal mengonversi dan menyimpan PDF ke database.";
        setError(msg);
        return;
      }

      onCreate({
        doc: payload.document,
        stats: payload.stats,
        warnings: payload.warnings,
      });
      resetState();
      onOpenChange(false);
    } catch {
      setError("Terjadi gangguan jaringan saat mengirim PDF ke server.");
    } finally {
      setConverting(false);
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!nextOpen && !converting) {
          resetState();
        }
        onOpenChange(nextOpen);
      }}
    >
      <DialogContent
        showCloseButton={false}
        className="flex flex-col gap-0 overflow-hidden rounded-[16px] border border-centrion-line bg-white p-0 shadow-xl sm:max-w-[560px]"
      >
        <DialogHeader className="flex flex-row items-start justify-between gap-4 border-b border-centrion-line/70 px-6 py-5">
          <div className="flex items-start gap-3.5">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-[10px] border border-centrion-sky/40 bg-[#eff6ff] text-centrion-primary">
              <FileUp className="size-5" />
            </div>
            <div className="space-y-1 text-left">
              <DialogTitle className="font-heading text-[18px] leading-tight font-bold text-centrion-primary">
                Upload PDF Document
              </DialogTitle>
              <DialogDescription className="text-[13px] leading-snug text-slate-500">
                Konversi lokal ke Markdown (.md) dan simpan sebagai Draft untuk
                direview.
              </DialogDescription>
            </div>
          </div>
          <DialogClose asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={converting}
              className="shrink-0 rounded-[8px] text-slate-400 hover:bg-slate-100 hover:text-centrion-primary"
            >
              <X className="size-4" />
              <span className="sr-only">Close</span>
            </Button>
          </DialogClose>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="min-w-0">
          <div className="min-w-0 space-y-5 px-6 py-5">
            {error ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-[10px] border border-[#fecaca] bg-[#fef2f2] px-3.5 py-2.5 text-[13px] text-[#b91c1c]"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{error}</span>
              </div>
            ) : null}

            {/* PDF Dropzone */}
            <div className="min-w-0 space-y-2">
              <div className="flex items-center justify-between">
                <Label
                  htmlFor="upload-pdf-file"
                  className="text-[13px] font-semibold text-centrion-deep"
                >
                  File PDF
                </Label>
                <span className="text-[11.5px] font-medium text-slate-400">
                  PDF · Maks. 15 MB
                </span>
              </div>

              <input
                ref={fileInputRef}
                id="upload-pdf-file"
                type="file"
                accept=".pdf,application/pdf"
                className="sr-only"
                onChange={(e) => handleSelectFile(e.target.files?.[0] ?? null)}
              />

              {selectedFile ? (
                <div className="flex min-w-0 items-center justify-between gap-3 rounded-[12px] border border-centrion-sky bg-[#eff6ff]/70 p-3.5">
                  <div className="flex min-w-0 flex-1 items-center gap-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-[9px] bg-white text-centrion-primary shadow-xs ring-1 ring-centrion-sky/40">
                      <FileText className="size-5" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-heading text-[13.5px] font-bold text-centrion-primary">
                        {selectedFile.name}
                      </p>
                      <p className="mt-0.5 text-[12px] text-slate-500">
                        {formatFileSize(selectedFile.size)} · Siap dikonversi
                      </p>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      disabled={converting}
                      onClick={() => fileInputRef.current?.click()}
                      className="h-8 rounded-[7px] border-centrion-sky/60 bg-white px-2.5 text-[12px] font-semibold text-centrion-primary hover:bg-[#e0eefe]"
                    >
                      Ganti
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      disabled={converting}
                      aria-label="Hapus file terpilih"
                      onClick={() => handleSelectFile(null)}
                      className="size-8 rounded-[7px] text-slate-400 hover:bg-white hover:text-[#b91c1c]"
                    >
                      <X className="size-4" />
                    </Button>
                  </div>
                </div>
              ) : (
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragging(true);
                  }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragging(false);
                    handleSelectFile(e.dataTransfer.files?.[0] ?? null);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      fileInputRef.current?.click();
                    }
                  }}
                  className={cn(
                    "group flex cursor-pointer flex-col items-center justify-center gap-2.5 rounded-[12px] border-[1.5px] border-dashed px-5 py-7 text-center transition-colors",
                    dragging
                      ? "border-centrion-primary bg-[#eff6ff]"
                      : "border-centrion-line bg-[#f8faff] hover:border-centrion-sky hover:bg-[#eff6ff]/60"
                  )}
                >
                  <div
                    className={cn(
                      "flex size-11 items-center justify-center rounded-full border border-centrion-sky/40 bg-white text-centrion-primary shadow-xs transition-transform group-hover:-translate-y-0.5",
                      dragging && "scale-105 border-centrion-primary"
                    )}
                  >
                    <Upload className="size-5" />
                  </div>
                  <div className="space-y-1">
                    <p className="text-[13.5px] font-semibold text-centrion-deep">
                      Tarik &amp; lepas file PDF, atau{" "}
                      <span className="text-centrion-primary underline decoration-centrion-sky underline-offset-2">
                        pilih dari komputer
                      </span>
                    </p>
                    <p className="text-[12px] text-slate-500">
                      100% diproses lokal · Heading, list, tabel, dan kode/JSON
                    </p>
                  </div>
                </div>
              )}
            </div>

            {/* Type & Version */}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1.55fr_1fr]">
              <div className="space-y-2">
                <Label className="text-[13px] font-semibold text-centrion-deep">
                  Document Type
                </Label>
                <div className="grid h-10 grid-cols-2 items-center rounded-[9px] bg-centrion-sidebar/75 p-1">
                  {(
                    [
                      { value: "FD", label: "FD · Functional" },
                      { value: "TD", label: "TD · Technical" },
                    ] as const
                  ).map((opt) => {
                    const active = kind === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          setKind(opt.value);
                          setParentTouched(false);
                          setCustomParentId("none");
                        }}
                        className={cn(
                          "h-full rounded-[7px] px-2.5 text-[12.5px] font-semibold whitespace-nowrap transition-colors",
                          active
                            ? "bg-centrion-active text-centrion-primary"
                            : "text-centrion-deep/70 hover:text-centrion-primary"
                        )}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label
                    htmlFor="upload-version"
                    className="text-[13px] font-semibold text-centrion-deep"
                  >
                    Version Label
                  </Label>
                  {!versionTouched ? (
                    <span className="text-[11px] font-medium text-slate-400">
                      Auto
                    </span>
                  ) : null}
                </div>
                <Input
                  id="upload-version"
                  placeholder="v1.0"
                  value={versionLabel}
                  onChange={(e) => {
                    setVersionTouched(true);
                    setCustomVersionLabel(e.target.value);
                  }}
                  maxLength={50}
                  className="h-10 rounded-[9px] border-centrion-line bg-white px-3.5 font-mono text-[13.5px] font-medium text-centrion-deep focus-visible:border-centrion-primary focus-visible:ring-centrion-primary/20"
                />
              </div>
            </div>

            {/* Title */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label
                  htmlFor="upload-title"
                  className="text-[13px] font-semibold text-centrion-deep"
                >
                  Title
                </Label>
                <span className="text-[11.5px] font-medium text-slate-400">
                  Opsional
                </span>
              </div>
              <Input
                id="upload-title"
                placeholder="Otomatis diambil dari judul PDF"
                value={titleOverride}
                onChange={(e) => setTitleOverride(e.target.value)}
                maxLength={255}
                className="h-10 rounded-[9px] border-centrion-line bg-white px-3.5 text-[13.5px] text-centrion-deep placeholder:text-slate-400 focus-visible:border-centrion-primary focus-visible:ring-centrion-primary/20"
              />
            </div>

            {/* Lineage / Parallel Version */}
            <div className="space-y-2 rounded-[11px] border border-centrion-line/80 bg-[#f8f9ff] p-3.5">
              <div className="flex items-center justify-between">
                <Label className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-centrion-deep">
                  <GitBranch className="size-3.5 text-centrion-amber" />
                  <span>Based on / Parent Version</span>
                </Label>
                <span className="text-[11.5px] font-medium text-slate-400">
                  Opsional
                </span>
              </div>
              <ParentVersionSelect
                value={selectedParentId}
                onValueChange={(value) => {
                  setParentTouched(true);
                  setCustomParentId(value);
                }}
                kind={kind}
                options={sameKindDocs}
              />
              <p className="text-[11.5px] leading-snug text-slate-500">
                Pilih parent yang sama jika project berjalan paralel agar tampil
                samping-sampingan di Dashboard.
              </p>
            </div>
          </div>

          <DialogFooter className="m-0 flex-col-reverse gap-2.5 rounded-none border-t border-centrion-line/70 bg-[#f8f9ff] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
            <span className="hidden text-[12px] text-slate-500 sm:inline">
              Status awal:{" "}
              <strong className="font-semibold text-centrion-deep">
                Draft
              </strong>{" "}
              (belum masuk SSOT)
            </span>
            <div className="flex items-center justify-end gap-2.5">
              <Button
                type="button"
                variant="outline"
                disabled={converting}
                onClick={() => {
                  resetState();
                  onOpenChange(false);
                }}
                className="h-10 rounded-[9px] border-centrion-line bg-white px-4 text-[13.5px] font-semibold text-centrion-deep hover:bg-slate-50"
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={converting || !selectedFile}
                className="h-10 gap-2 rounded-[9px] bg-centrion-primary px-5 text-[13.5px] font-semibold text-white hover:bg-centrion-primary-hover disabled:opacity-50"
              >
                {converting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    <span>Converting...</span>
                  </>
                ) : (
                  <>
                    <Upload className="size-4" />
                    <span>Convert &amp; Save</span>
                  </>
                )}
              </Button>
            </div>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
