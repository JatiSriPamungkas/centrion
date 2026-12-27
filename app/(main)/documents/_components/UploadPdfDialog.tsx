"use client";

import * as React from "react";
import { AlertCircle, FileText, Loader2, Upload } from "lucide-react";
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
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

export interface ConvertedSavedPayload {
  doc: DocumentItem;
  stats: PdfConversionStats;
  warnings: string[];
}

interface UploadPdfDialogProps {
  open: boolean;
  documents: Pick<DocumentItem, "kind" | "versionLabel">[];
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
  const [titleOverride, setTitleOverride] = React.useState("");
  const [dragging, setDragging] = React.useState(false);
  const [converting, setConverting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const versionLabel = versionTouched
    ? customVersionLabel
    : suggestNextVersionLabel(documents, kind);

  function resetState() {
    setSelectedFile(null);
    setTitleOverride("");
    setCustomVersionLabel("");
    setVersionTouched(false);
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
      <DialogContent className="sm:max-w-[490px]">
        <DialogHeader>
          <DialogTitle className="font-heading text-centrion-primary">
            Upload PDF → Markdown (.md)
          </DialogTitle>
          <DialogDescription>
            PDF dikonversi secara lokal menjadi Markdown SSOT dan langsung
            disimpan ke PostgreSQL sebagai Draft untuk direview.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error ? (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-[9px] border border-[#fecaca] bg-[#fef2f2] px-3.5 py-2.5 text-[13px] text-[#b91c1c]"
            >
              <AlertCircle className="mt-0.5 size-4 shrink-0" />
              <span>{error}</span>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="upload-pdf-file">File PDF (Maks. 15 MB)</Label>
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
                "flex cursor-pointer flex-col items-center justify-center gap-2 rounded-[10px] border-2 border-dashed px-4 py-6 text-center transition-colors",
                dragging
                  ? "border-centrion-primary bg-[#eff6ff]"
                  : selectedFile
                    ? "border-centrion-sky bg-[#f8fbff]"
                    : "border-centrion-line bg-[#fcfdff] hover:border-centrion-sky hover:bg-[#f8fbff]"
              )}
            >
              <input
                ref={fileInputRef}
                id="upload-pdf-file"
                type="file"
                accept=".pdf,application/pdf"
                className="sr-only"
                onChange={(e) => handleSelectFile(e.target.files?.[0] ?? null)}
              />
              {selectedFile ? (
                <>
                  <FileText className="size-7 text-centrion-primary" />
                  <p className="max-w-full truncate font-heading text-[14px] font-semibold text-centrion-primary">
                    {selectedFile.name}
                  </p>
                  <p className="text-[12px] text-muted-foreground">
                    {formatFileSize(selectedFile.size)} · Klik untuk ganti file
                  </p>
                </>
              ) : (
                <>
                  <Upload className="size-7 text-centrion-primary/75" />
                  <p className="text-[13.5px] font-medium text-[#1e293b]">
                    Tarik &amp; lepas file PDF ke sini, atau klik untuk memilih
                  </p>
                  <p className="text-[12px] text-muted-foreground">
                    100% diproses lokal · Mendukung heading, list, tabel, &amp;
                    kode/JSON
                  </p>
                </>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="upload-title">
              Title <span className="font-normal text-muted-foreground">(opsional)</span>
            </Label>
            <Input
              id="upload-title"
              placeholder="Otomatis diambil dari judul PDF"
              value={titleOverride}
              onChange={(e) => setTitleOverride(e.target.value)}
              maxLength={255}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Document Type</Label>
              <Select
                value={kind}
                onValueChange={(value) => {
                  setKind(value as DocumentKind);
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="FD">Functional Design (FD)</SelectItem>
                  <SelectItem value="TD">Technical Design (TD)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="upload-version">Version Label</Label>
              <Input
                id="upload-version"
                placeholder="v2.3"
                value={versionLabel}
                onChange={(e) => {
                  setVersionTouched(true);
                  setCustomVersionLabel(e.target.value);
                }}
                maxLength={50}
              />
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={converting}
              onClick={() => {
                resetState();
                onOpenChange(false);
              }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={converting || !selectedFile}
              className="gap-1.5 bg-centrion-primary text-white hover:bg-centrion-primary-hover"
            >
              {converting ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>Converting &amp; Saving...</span>
                </>
              ) : (
                <>
                  <Upload className="size-4" />
                  <span>Convert &amp; Save</span>
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
