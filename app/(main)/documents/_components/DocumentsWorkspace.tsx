"use client";

import * as React from "react";
import { AlertTriangle, Check, Copy, Download, Eye, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import type { PdfConversionStats } from "@/lib/pdf-to-markdown";
import type { ProjectCapabilities } from "@/lib/rbac";
import { cn } from "@/lib/utils";
import type { DocumentItem } from "@/types/centrion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  DocumentListSidebar,
  type DocumentFilter,
} from "./DocumentListSidebar";
import { MarkdownPreview } from "./MarkdownPreview";
import {
  UploadPdfDialog,
  type ConvertedPreviewPayload,
} from "./UploadPdfDialog";

interface DocumentsWorkspaceProps {
  initialDocuments: DocumentItem[];
  capabilities: ProjectCapabilities;
}

export function DocumentsWorkspace({
  initialDocuments,
  capabilities,
}: DocumentsWorkspaceProps) {
  const [documents, setDocuments] = React.useState<DocumentItem[]>(initialDocuments);
  const [selectedId, setSelectedId] = React.useState<string | null>(
    initialDocuments[0]?.id ?? null
  );
  const [filter, setFilter] = React.useState<DocumentFilter>("ALL");
  const [searchQuery, setSearchQuery] = React.useState("");
  const [mode, setMode] = React.useState<"preview" | "edit">("preview");
  const [draftMarkdown, setDraftMarkdown] = React.useState<string>(
    initialDocuments[0]?.markdown ?? ""
  );
  const [uploadOpen, setUploadOpen] = React.useState(false);
  const [previewMetaById, setPreviewMetaById] = React.useState<
    Record<string, { stats: PdfConversionStats; warnings: string[] }>
  >({});

  const selectedDoc = React.useMemo(
    () => documents.find((doc) => doc.id === selectedId) ?? null,
    [documents, selectedId]
  );
  const selectedPreviewMeta = selectedDoc
    ? previewMetaById[selectedDoc.id] ?? null
    : null;

  const effectiveMode = capabilities.canEditDocument ? mode : "preview";
  const isDirty = selectedDoc !== null && draftMarkdown !== selectedDoc.markdown;

  const filteredDocuments = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return documents.filter((doc) => {
      if (filter !== "ALL" && doc.kind !== filter) return false;
      if (!q) return true;
      return (
        doc.filename.toLowerCase().includes(q) ||
        doc.title.toLowerCase().includes(q) ||
        doc.sourcePdf.toLowerCase().includes(q)
      );
    });
  }, [documents, filter, searchQuery]);

  function handleSelect(id: string) {
    const target = documents.find((doc) => doc.id === id);
    if (!target) return;
    setSelectedId(id);
    setDraftMarkdown(target.markdown);
  }

  function handleSave() {
    if (!capabilities.canEditDocument || !selectedDoc) return;
    setDocuments((prev) =>
      prev.map((doc) =>
        doc.id === selectedDoc.id ? { ...doc, markdown: draftMarkdown } : doc
      )
    );
    toast.info(
      `Disimpan sementara di preview lokal (${selectedDoc.filename}) — save ke DB belum diaktifkan.`
    );
  }

  async function handleCopyMarkdown() {
    if (!selectedDoc) return;
    try {
      await navigator.clipboard.writeText(draftMarkdown);
      toast.success(`Markdown ${selectedDoc.filename} disalin.`);
    } catch {
      toast.error("Gagal menyalin ke clipboard.");
    }
  }

  function handleDownloadMarkdown() {
    if (!selectedDoc) return;
    const blob = new Blob([draftMarkdown], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = selectedDoc.filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success(`Mengunduh ${selectedDoc.filename}`);
  }

  function handleDelete() {
    if (!capabilities.canDeleteDocument || !selectedDoc) return;
    const removedName = selectedDoc.filename;
    const remaining = documents.filter((doc) => doc.id !== selectedDoc.id);
    setDocuments(remaining);
    setPreviewMetaById((prev) => {
      const next = { ...prev };
      delete next[selectedDoc.id];
      return next;
    });
    setSelectedId(remaining[0]?.id ?? null);
    setDraftMarkdown(remaining[0]?.markdown ?? "");
    toast.info(
      `Dihapus dari preview lokal (${removedName}) — DB belum diubah.`
    );
  }

  function handleUploadCreated({
    doc,
    stats,
    warnings,
  }: ConvertedPreviewPayload) {
    if (!capabilities.canUploadDocument) return;
    setDocuments((prev) => [doc, ...prev]);
    setPreviewMetaById((prev) => ({
      ...prev,
      [doc.id]: { stats, warnings },
    }));
    setFilter("ALL");
    setSearchQuery("");
    setSelectedId(doc.id);
    setDraftMarkdown(doc.markdown);
    setMode("preview");
    toast.success(
      `Berhasil konversi ${doc.sourcePdf} → ${doc.filename} (${stats.pageCount} hal, ${stats.durationMs} ms) — belum disimpan ke DB.`
    );
  }

  return (
    <>
      <Card className="overflow-hidden rounded-[12px] border border-centrion-line bg-white py-0 shadow-none">
        <div className="flex min-h-[calc(100vh-220px)] flex-col md:h-[calc(100vh-220px)] md:min-h-[468px] md:flex-row">
          <DocumentListSidebar
            documents={filteredDocuments}
            selectedId={selectedId}
            filter={filter}
            searchQuery={searchQuery}
            onFilterChange={setFilter}
            onSearchChange={setSearchQuery}
            onSelect={handleSelect}
            onOpenUpload={() => setUploadOpen(true)}
            canUpload={capabilities.canUploadDocument}
          />

          <div className="flex min-w-0 flex-1 flex-col md:min-h-0">
            {selectedDoc ? (
              <>
                {/* Editor Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-centrion-line px-5 py-3.5">
                  <p className="truncate font-heading text-[16.5px] font-bold text-centrion-primary">
                    {selectedDoc.filename}
                  </p>

                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleCopyMarkdown}
                      className="h-9 gap-1.5 rounded-[8px] border-centrion-line bg-white px-3 text-[13px] font-semibold text-centrion-primary hover:bg-[#eff6ff] hover:text-centrion-primary"
                    >
                      <Copy className="size-3.5" />
                      <span>Copy</span>
                    </Button>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={handleDownloadMarkdown}
                      className="h-9 gap-1.5 rounded-[8px] border-centrion-line bg-white px-3 text-[13px] font-semibold text-centrion-primary hover:bg-[#eff6ff] hover:text-centrion-primary"
                    >
                      <Download className="size-4" />
                      <span>.md</span>
                    </Button>

                    {capabilities.canEditDocument ? (
                      <>
                        {/* Edit / Preview toggle */}
                        <div className="flex items-center rounded-[7px] border border-centrion-line bg-[#f1f5f9] p-0.5">
                          <button
                            type="button"
                            onClick={() => setMode("edit")}
                            aria-label="Edit Markdown"
                            className={cn(
                              "flex size-7 items-center justify-center rounded-[5px] transition-colors",
                              effectiveMode === "edit"
                                ? "bg-centrion-primary text-white"
                                : "text-[#475569] hover:text-centrion-primary"
                            )}
                          >
                            <Pencil className="size-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setMode("preview")}
                            aria-label="Preview Markdown"
                            className={cn(
                              "flex size-7 items-center justify-center rounded-[5px] transition-colors",
                              effectiveMode === "preview"
                                ? "bg-centrion-primary text-white"
                                : "text-[#475569] hover:text-centrion-primary"
                            )}
                          >
                            <Eye className="size-3.5" />
                          </button>
                        </div>

                        <Badge
                          variant="outline"
                          className={cn(
                            "h-8 gap-1.5 rounded-[7px] px-3 text-[12.5px] font-semibold",
                            selectedPreviewMeta
                              ? "border-centrion-amber bg-[#fffbeb] text-[#92400e]"
                              : isDirty
                                ? "border-[#fde68a] bg-[#fef3c7] text-[#92400e]"
                                : "border-[#bbf7d0] bg-[#dcfce7] text-[#15803d]"
                          )}
                        >
                          <Check className="size-3.5" />
                          <span>
                            {selectedPreviewMeta
                              ? "Preview Only"
                              : isDirty
                                ? "Unsaved"
                                : "Saved"}
                          </span>
                        </Badge>

                        <Button
                          type="button"
                          size="sm"
                          onClick={handleSave}
                          disabled={!isDirty}
                          className="h-9 gap-1.5 rounded-[8px] bg-centrion-primary px-3.5 text-[13px] font-semibold text-white hover:bg-centrion-primary-hover disabled:opacity-70"
                        >
                          <Check className="size-4" />
                          <span>Save</span>
                        </Button>
                      </>
                    ) : null}

                    {capabilities.canDeleteDocument ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        onClick={handleDelete}
                        aria-label={`Delete ${selectedDoc.filename}`}
                        className="size-9 rounded-[8px] border-[#fecaca] bg-[#fef2f2] text-[#b91c1c] hover:bg-[#fee2e2] hover:text-[#991b1b]"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    ) : null}
                  </div>
                </div>

                {/* Conversion engine telemetry banner (preview-only uploads) */}
                {selectedPreviewMeta ? (
                  <div className="space-y-2 border-b border-centrion-line bg-[#f8fbff] px-5 py-3">
                    <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-[#334155]">
                      <Badge
                        variant="outline"
                        className="border-centrion-amber bg-[#fffbeb] text-[11.5px] font-semibold text-[#92400e]"
                      >
                        Belum disimpan ke DB
                      </Badge>
                      <span>
                        <strong>{selectedPreviewMeta.stats.pageCount}</strong>{" "}
                        hal
                      </span>
                      <span className="text-slate-300">·</span>
                      <span>
                        <strong>{selectedPreviewMeta.stats.wordCount}</strong>{" "}
                        kata
                      </span>
                      <span className="text-slate-300">·</span>
                      <span>
                        <strong>
                          {selectedPreviewMeta.stats.headingCount}
                        </strong>{" "}
                        heading
                      </span>
                      <span className="text-slate-300">·</span>
                      <span>
                        <strong>{selectedPreviewMeta.stats.tableCount}</strong>{" "}
                        tabel
                      </span>
                      <span className="text-slate-300">·</span>
                      <span>
                        <strong>
                          {selectedPreviewMeta.stats.codeBlockCount}
                        </strong>{" "}
                        blok kode
                      </span>
                      <span className="text-slate-300">·</span>
                      <span>
                        <strong>
                          {selectedPreviewMeta.stats.listItemCount}
                        </strong>{" "}
                        item list
                      </span>
                      {selectedPreviewMeta.stats.strippedWatermarkSpans > 0 ? (
                        <>
                          <span className="text-slate-300">·</span>
                          <span>
                            <strong>
                              {selectedPreviewMeta.stats.strippedWatermarkSpans}
                            </strong>{" "}
                            watermark
                          </span>
                        </>
                      ) : null}
                      {selectedPreviewMeta.stats.strippedTocLines > 0 ? (
                        <>
                          <span className="text-slate-300">·</span>
                          <span>
                            <strong>
                              {selectedPreviewMeta.stats.strippedTocLines}
                            </strong>{" "}
                            TOC dibersihkan
                          </span>
                        </>
                      ) : null}
                      {selectedPreviewMeta.stats.mergedTableLines > 0 ? (
                        <>
                          <span className="text-slate-300">·</span>
                          <span>
                            <strong>
                              {selectedPreviewMeta.stats.mergedTableLines}
                            </strong>{" "}
                            baris tabel digabung
                          </span>
                        </>
                      ) : null}
                      <span className="text-slate-300">·</span>
                      <span>{selectedPreviewMeta.stats.durationMs} ms</span>
                    </div>
                    {selectedPreviewMeta.warnings.length > 0 ? (
                      <div className="space-y-1">
                        {selectedPreviewMeta.warnings.map((warning, idx) => (
                          <p
                            key={idx}
                            className="flex items-center gap-1.5 text-[12.5px] text-[#92400e]"
                          >
                            <AlertTriangle className="size-3.5 shrink-0" />
                            <span>{warning}</span>
                          </p>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ) : null}

                {/* Body: Preview or Markdown Editor */}
                <div className="min-h-0 flex-1 overflow-y-auto bg-white">
                  {effectiveMode === "preview" ? (
                    <MarkdownPreview
                      markdown={draftMarkdown}
                      versionLabel={selectedDoc.versionLabel}
                      dateLabel={selectedDoc.dateLabel}
                      sourcePdf={selectedDoc.sourcePdf}
                    />
                  ) : (
                    <div className="h-full p-5">
                      <Textarea
                        value={draftMarkdown}
                        onChange={(e) => setDraftMarkdown(e.target.value)}
                        aria-label="Markdown source editor"
                        className="min-h-[580px] resize-none rounded-[9px] border-centrion-line bg-[#fcfdff] font-sans text-[15px] leading-relaxed text-[#1e293b] focus-visible:border-centrion-primary focus-visible:ring-centrion-primary/20"
                      />
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center gap-3 p-10 text-center">
                <p className="font-heading text-[16px] font-bold text-centrion-primary">
                  No document selected
                </p>
                <p className="max-w-sm text-[13px] text-muted-foreground">
                  {capabilities.canUploadDocument
                    ? "Choose a Markdown file from the list or upload a PDF to create a new mock SSOT document."
                    : "Choose a Markdown file from the list to review the SSOT document."}
                </p>
                {capabilities.canUploadDocument ? (
                  <Button
                    type="button"
                    onClick={() => setUploadOpen(true)}
                    className="bg-centrion-primary text-white hover:bg-centrion-primary-hover"
                  >
                    Upload PDF → .md
                  </Button>
                ) : null}
              </div>
            )}
          </div>
        </div>
      </Card>

      {capabilities.canUploadDocument ? (
        <UploadPdfDialog
          open={uploadOpen}
          onOpenChange={setUploadOpen}
          onCreate={handleUploadCreated}
        />
      ) : null}
    </>
  );
}
