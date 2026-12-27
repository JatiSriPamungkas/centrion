"use client";

import * as React from "react";
import { Upload } from "lucide-react";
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

interface UploadPdfDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreate: (doc: DocumentItem) => void;
}

export function UploadPdfDialog({
  open,
  onOpenChange,
  onCreate,
}: UploadPdfDialogProps) {
  const [pdfName, setPdfName] = React.useState("");
  const [kind, setKind] = React.useState<DocumentKind>("FD");
  const [versionLabel, setVersionLabel] = React.useState("v2.1");

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanedPdf = (pdfName.trim() || `${kind}_IDMS_Draft.pdf`).replace(
      /\.pdf$/i,
      ""
    );
    const filename = `${cleanedPdf}_${versionLabel}.md`;
    const today = new Date().toLocaleDateString("id-ID", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    });

    const newDoc: DocumentItem = {
      id: `mock-${Date.now()}`,
      filename,
      kind,
      versionLabel: versionLabel.trim() || "Draft",
      status: "Draft",
      sourcePdf: `${cleanedPdf}.pdf`,
      dateLabel: today,
      title: `${kind === "FD" ? "Functional Design (FD)" : "Technical Design (TD)"} — ${cleanedPdf}`,
      markdown: `# ${kind === "FD" ? "Functional Design (FD)" : "Technical Design (TD)"} — ${cleanedPdf}

Dokumen draft ini merupakan simulasi hasil konversi PDF → Markdown pada Phase 1 (tanpa backend conversion engine).

| Atribut | Detail Spesifikasi |
| --- | --- |
| Sumber PDF | ${cleanedPdf}.pdf |
| Kategori | ${kind === "FD" ? "Functional Design (FD)" : "Technical Design (TD)"} |
| Versi | ${versionLabel.trim() || "Draft"} |
| Status | Draft — Menunggu review & penyesuaian |

## 2. Catatan Perubahan

- Tambahkan ringkasan aturan bisnis atau spesifikasi endpoint hasil review dokumen.
- Tandai dokumen Ready ketika siap dibandingkan di halaman Document Versioning.`,
    };

    onCreate(newDoc);
    setPdfName("");
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[460px]">
        <DialogHeader>
          <DialogTitle className="font-heading text-centrion-primary">
            Upload PDF → Markdown (.md)
          </DialogTitle>
          <DialogDescription>
            Phase 1 mock flow: creates a local draft Markdown entry from a
            simulated PDF conversion.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="upload-pdf-file">Choose PDF (Optional mock)</Label>
            <Input
              id="upload-pdf-file"
              type="file"
              accept=".pdf"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) setPdfName(file.name);
              }}
              className="h-10 cursor-pointer"
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="upload-pdf-name">Document Name</Label>
            <Input
              id="upload-pdf-name"
              placeholder="e.g. FD_IDMS_MVP2_CR.pdf"
              value={pdfName}
              onChange={(e) => setPdfName(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Document Type</Label>
              <Select
                value={kind}
                onValueChange={(value) => setKind(value as DocumentKind)}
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
              <Label htmlFor="upload-version">Version</Label>
              <Input
                id="upload-version"
                placeholder="v2.1"
                value={versionLabel}
                onChange={(e) => setVersionLabel(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              className="gap-1.5 bg-centrion-primary text-white hover:bg-centrion-primary-hover"
            >
              <Upload className="size-4" />
              <span>Convert (Mock)</span>
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
