"use client";

import * as React from "react";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Copy,
  Download,
  Eye,
  FilePenLine,
  GitMerge,
  Loader2,
  Pencil,
  Settings2,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import type { PdfConversionStats } from "@/lib/pdf-to-markdown";
import type { ProjectCapabilities } from "@/lib/rbac";
import type { MergePreviewResult } from "@/lib/ssot-service";
import { cn } from "@/lib/utils";
import type {
  DocumentItem,
  DocumentKind,
  DocumentRevisionMode,
  MergeMappingInput,
} from "@/types/centrion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import {
  commitDocumentMergeAction,
  deleteDocumentAction,
  previewDocumentMergeAction,
  saveDocumentContentAction,
  updateDocumentMetadataAction,
  updateDocumentStatusAction,
} from "../actions";
import {
  DocumentListSidebar,
  type DocumentFilter,
} from "./DocumentListSidebar";
import { EditDocumentDialog } from "./EditDocumentDialog";
import { MarkdownPreview } from "./MarkdownPreview";
import { MergeCatalogDialog } from "./MergeCatalogDialog";
import {
  UploadPdfDialog,
  type ConvertedSavedPayload,
} from "./UploadPdfDialog";

interface DocumentsWorkspaceProps {
  initialDocuments: DocumentItem[];
  capabilities: ProjectCapabilities;
}

export function DocumentsWorkspace({
  initialDocuments,
  capabilities,
}: DocumentsWorkspaceProps) {
  const router = useRouter();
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
  const [editMetaOpen, setEditMetaOpen] = React.useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = React.useState(false);
  const [mergeOpen, setMergeOpen] = React.useState(false);
  const [mergeLoading, setMergeLoading] = React.useState(false);
  const [mergePreview, setMergePreview] =
    React.useState<MergePreviewResult | null>(null);
  const [isSaving, setIsSaving] = React.useState(false);
  const [isUpdatingStatus, setIsUpdatingStatus] = React.useState(false);
  const [isDeleting, setIsDeleting] = React.useState(false);
  const [conversionMetaById, setConversionMetaById] = React.useState<
    Record<string, { stats: PdfConversionStats; warnings: string[] }>
  >({});

  const selectedDoc = React.useMemo(
    () => documents.find((doc) => doc.id === selectedId) ?? null,
    [documents, selectedId]
  );
  const selectedConversionMeta = selectedDoc
    ? conversionMetaById[selectedDoc.id] ?? null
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

  async function handleSave() {
    if (!capabilities.canEditDocument || !selectedDoc || isSaving || !isDirty) {
      return;
    }

    setIsSaving(true);
    try {
      const result = await saveDocumentContentAction({
        id: selectedDoc.id,
        markdown: draftMarkdown,
      });

      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      setDocuments((prev) =>
        prev.map((doc) =>
          doc.id === result.document.id ? result.document : doc
        )
      );
      setDraftMarkdown(result.document.markdown);
      toast.success(`Perubahan ${result.document.filename} disimpan ke database.`);
    } catch {
      toast.error("Gagal menyimpan perubahan ke server.");
    } finally {
      setIsSaving(false);
    }
  }

  async function handleSaveMetadata(input: {
    id: string;
    title: string;
    versionLabel: string;
    kind: DocumentKind;
    previousDocumentId: string | null;
  }): Promise<string | null> {
    if (!capabilities.canEditDocument) {
      return "Anda tidak memiliki izin untuk mengedit metadata dokumen.";
    }

    try {
      const result = await updateDocumentMetadataAction(input);
      if (!result.ok) {
        return result.error;
      }

      setDocuments((prev) =>
        prev.map((doc) =>
          doc.id === result.document.id ? result.document : doc
        )
      );
      toast.success(`Info ${result.document.filename} diperbarui.`);
      return null;
    } catch {
      return "Gagal memperbarui metadata dokumen.";
    }
  }

  async function handleOpenMergeDialog() {
    if (!capabilities.canApproveDocument || !selectedDoc) return;
    setMergeOpen(true);
    setMergeLoading(true);
    setMergePreview(null);
    try {
      const res = await previewDocumentMergeAction({ id: selectedDoc.id });
      if (!res.ok) {
        toast.error(res.error);
        setMergeOpen(false);
        return;
      }
      setMergePreview(res.preview);
    } catch {
      toast.error("Gagal menyiapkan preview merge SSOT.");
      setMergeOpen(false);
    } finally {
      setMergeLoading(false);
    }
  }

  async function handleCommitMerge(input: {
    id: string;
    revisionMode: DocumentRevisionMode;
    mappings: MergeMappingInput[];
  }): Promise<string | null> {
    try {
      const res = await commitDocumentMergeAction(input);
      if (!res.ok) {
        return res.error;
      }
      setDocuments((prev) =>
        prev.map((doc) => (doc.id === res.document.id ? res.document : doc))
      );
      toast.success(
        `Merged ${res.document.filename}: +${res.summary.addedCount} baru, ~${res.summary.modifiedCount} update (total aktif: ${res.summary.totalCatalogActive}).`
      );
      return null;
    } catch {
      return "Gagal melakukan merge ke Living SSOT Catalog.";
    }
  }

  async function handleToggleStatus() {
    if (!capabilities.canApproveDocument || !selectedDoc || isUpdatingStatus) {
      return;
    }

    if (selectedDoc.status === "Draft") {
      await handleOpenMergeDialog();
      return;
    }

    setIsUpdatingStatus(true);
    try {
      const result = await updateDocumentStatusAction({
        id: selectedDoc.id,
        status: "Draft",
      });

      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      setDocuments((prev) =>
        prev.map((doc) =>
          doc.id === result.document.id ? result.document : doc
        )
      );
      toast.success(
        `${result.document.filename} dikembalikan ke Draft dan dikeluarkan dari snapshot aktif.`
      );
    } catch {
      toast.error("Gagal memperbarui status dokumen.");
    } finally {
      setIsUpdatingStatus(false);
    }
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

  async function handleConfirmDelete() {
    if (!capabilities.canDeleteDocument || !selectedDoc || isDeleting) return;

    const targetId = selectedDoc.id;
    const removedName = selectedDoc.filename;
    setIsDeleting(true);
    try {
      const result = await deleteDocumentAction({ id: targetId });
      if (!result.ok) {
        toast.error(result.error);
        return;
      }

      const remaining = documents.filter((doc) => doc.id !== targetId);
      setDocuments(remaining);
      setConversionMetaById((prev) => {
        const next = { ...prev };
        delete next[targetId];
        return next;
      });
      setSelectedId(remaining[0]?.id ?? null);
      setDraftMarkdown(remaining[0]?.markdown ?? "");
      setDeleteDialogOpen(false);
      toast.success(`Dokumen ${removedName} dihapus dari database.`);
    } catch {
      toast.error("Gagal menghapus dokumen dari server.");
    } finally {
      setIsDeleting(false);
    }
  }

  function handleUploadCreated({
    doc,
    stats,
    warnings,
  }: ConvertedSavedPayload) {
    if (!capabilities.canUploadDocument) return;
    setDocuments((prev) => [doc, ...prev]);
    setConversionMetaById((prev) => ({
      ...prev,
      [doc.id]: { stats, warnings },
    }));
    setFilter("ALL");
    setSearchQuery("");
    setSelectedId(doc.id);
    setDraftMarkdown(doc.markdown);
    setMode("preview");
    toast.success(
      `${doc.sourcePdf} → ${doc.filename} tersimpan ke database (${stats.pageCount} hal, ${stats.durationMs} ms).`
    );
    router.refresh();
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
                  <div className="flex min-w-0 items-center gap-1.5">
                    <p className="truncate font-heading text-[16.5px] font-bold text-centrion-primary">
                      {selectedDoc.filename}
                    </p>
                    {capabilities.canEditDocument ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        onClick={() => setEditMetaOpen(true)}
                        aria-label={`Edit info for ${selectedDoc.filename}`}
                        title="Edit title, type, and version"
                        className="size-7 shrink-0 rounded-[6px] text-[#64748b] hover:bg-[#eff6ff] hover:text-centrion-primary"
                      >
                        <Settings2 className="size-3.5" />
                      </Button>
                    ) : null}
                  </div>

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

                    {capabilities.canApproveDocument ? (
                      <>
                        {selectedDoc.status === "Ready" &&
                        selectedDoc.mergedCount === 0 ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={handleOpenMergeDialog}
                            className="h-9 gap-1.5 rounded-[8px] border-centrion-sky/80 bg-[#eff6ff] px-3 text-[13px] font-semibold text-centrion-primary hover:bg-[#dbeafe]"
                          >
                            <GitMerge className="size-3.5" />
                            <span>Sync SSOT</span>
                          </Button>
                        ) : null}

                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          disabled={isUpdatingStatus}
                          onClick={handleToggleStatus}
                          className={cn(
                            "h-9 gap-1.5 rounded-[8px] px-3 text-[13px] font-semibold",
                            selectedDoc.status === "Ready"
                              ? "border-[#fde68a] bg-[#fffbeb] text-[#92400e] hover:bg-[#fef3c7] hover:text-[#78350f]"
                              : "border-[#bbf7d0] bg-[#f0fdf4] text-[#15803d] hover:bg-[#dcfce7] hover:text-[#166534]"
                          )}
                        >
                          {isUpdatingStatus ? (
                            <Loader2 className="size-3.5 animate-spin" />
                          ) : selectedDoc.status === "Ready" ? (
                            <FilePenLine className="size-3.5" />
                          ) : (
                            <CheckCircle2 className="size-3.5" />
                          )}
                          <span>
                            {selectedDoc.status === "Ready"
                              ? "Set Draft"
                              : "Mark Ready & Merge"}
                          </span>
                        </Button>
                      </>
                    ) : null}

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
                            isDirty
                              ? "border-[#fde68a] bg-[#fef3c7] text-[#92400e]"
                              : "border-[#bbf7d0] bg-[#dcfce7] text-[#15803d]"
                          )}
                        >
                          <Check className="size-3.5" />
                          <span>{isDirty ? "Unsaved" : "Saved"}</span>
                        </Badge>

                        <Button
                          type="button"
                          size="sm"
                          onClick={handleSave}
                          disabled={!isDirty || isSaving}
                          className="h-9 gap-1.5 rounded-[8px] bg-centrion-primary px-3.5 text-[13px] font-semibold text-white hover:bg-centrion-primary-hover disabled:opacity-70"
                        >
                          {isSaving ? (
                            <Loader2 className="size-4 animate-spin" />
                          ) : (
                            <Check className="size-4" />
                          )}
                          <span>{isSaving ? "Saving..." : "Save"}</span>
                        </Button>
                      </>
                    ) : null}

                    {capabilities.canDeleteDocument ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="icon"
                        disabled={isDeleting}
                        onClick={() => setDeleteDialogOpen(true)}
                        aria-label={`Delete ${selectedDoc.filename}`}
                        className="size-9 rounded-[8px] border-[#fecaca] bg-[#fef2f2] text-[#b91c1c] hover:bg-[#fee2e2] hover:text-[#991b1b]"
                      >
                        <Trash2 className="size-4" />
                      </Button>
                    ) : null}
                  </div>
                </div>

                {/* Conversion engine telemetry banner (newly uploaded documents) */}
                {selectedConversionMeta ? (
                  <div className="space-y-2 border-b border-centrion-line bg-[#f8fbff] px-5 py-3">
                    <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-[#334155]">
                      <Badge
                        variant="outline"
                        className="border-[#bbf7d0] bg-[#dcfce7] text-[11.5px] font-semibold text-[#15803d]"
                      >
                        Tersimpan di DB · {selectedDoc.status}
                      </Badge>
                      <span>
                        <strong>{selectedConversionMeta.stats.pageCount}</strong>{" "}
                        hal
                      </span>
                      <span className="text-slate-300">·</span>
                      <span>
                        <strong>{selectedConversionMeta.stats.wordCount}</strong>{" "}
                        kata
                      </span>
                      <span className="text-slate-300">·</span>
                      <span>
                        <strong>
                          {selectedConversionMeta.stats.headingCount}
                        </strong>{" "}
                        heading
                      </span>
                      <span className="text-slate-300">·</span>
                      <span>
                        <strong>
                          {selectedConversionMeta.stats.tableCount}
                        </strong>{" "}
                        tabel
                      </span>
                      <span className="text-slate-300">·</span>
                      <span>
                        <strong>
                          {selectedConversionMeta.stats.codeBlockCount}
                        </strong>{" "}
                        blok kode
                      </span>
                      <span className="text-slate-300">·</span>
                      <span>
                        <strong>
                          {selectedConversionMeta.stats.listItemCount}
                        </strong>{" "}
                        item list
                      </span>
                      {selectedConversionMeta.stats.strippedWatermarkSpans > 0 ? (
                        <>
                          <span className="text-slate-300">·</span>
                          <span>
                            <strong>
                              {
                                selectedConversionMeta.stats
                                  .strippedWatermarkSpans
                              }
                            </strong>{" "}
                            watermark
                          </span>
                        </>
                      ) : null}
                      {selectedConversionMeta.stats.strippedTocLines > 0 ? (
                        <>
                          <span className="text-slate-300">·</span>
                          <span>
                            <strong>
                              {selectedConversionMeta.stats.strippedTocLines}
                            </strong>{" "}
                            TOC dibersihkan
                          </span>
                        </>
                      ) : null}
                      {selectedConversionMeta.stats.mergedTableLines > 0 ? (
                        <>
                          <span className="text-slate-300">·</span>
                          <span>
                            <strong>
                              {selectedConversionMeta.stats.mergedTableLines}
                            </strong>{" "}
                            baris tabel digabung
                          </span>
                        </>
                      ) : null}
                      <span className="text-slate-300">·</span>
                      <span>{selectedConversionMeta.stats.durationMs} ms</span>
                    </div>
                    {selectedConversionMeta.warnings.length > 0 ? (
                      <div className="space-y-1">
                        {selectedConversionMeta.warnings.map((warning, idx) => (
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
                      kind={selectedDoc.kind}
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
                    ? "Choose a Markdown file from the list or upload a PDF to save a new SSOT document."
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
          documents={documents}
          onOpenChange={setUploadOpen}
          onCreate={handleUploadCreated}
        />
      ) : null}

      {capabilities.canEditDocument ? (
        <EditDocumentDialog
          key={`edit-${selectedDoc?.id ?? "none"}-${editMetaOpen ? "open" : "closed"}`}
          open={editMetaOpen}
          document={selectedDoc}
          documents={documents}
          onOpenChange={setEditMetaOpen}
          onSave={handleSaveMetadata}
        />
      ) : null}

      {capabilities.canApproveDocument ? (
        <MergeCatalogDialog
          key={`merge-${mergePreview?.documentId ?? "none"}-${mergeOpen ? "open" : "closed"}`}
          open={mergeOpen}
          preview={mergePreview}
          loading={mergeLoading}
          onOpenChange={setMergeOpen}
          onCommit={handleCommitMerge}
        />
      ) : null}

      {capabilities.canDeleteDocument ? (
        <Dialog
          open={deleteDialogOpen}
          onOpenChange={(nextOpen) => {
            if (!isDeleting) setDeleteDialogOpen(nextOpen);
          }}
        >
          <DialogContent className="sm:max-w-[430px]">
            <DialogHeader>
              <DialogTitle className="font-heading text-[#b91c1c]">
                Hapus Dokumen?
              </DialogTitle>
              <DialogDescription>
                Dokumen{" "}
                <strong className="text-[#1e293b]">
                  {selectedDoc?.filename}
                </strong>{" "}
                akan dihapus permanen dari PostgreSQL beserta perbandingan versi
                yang terkait dengannya.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter className="pt-2">
              <Button
                type="button"
                variant="outline"
                disabled={isDeleting}
                onClick={() => setDeleteDialogOpen(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="gap-1.5 bg-[#b91c1c] text-white hover:bg-[#991b1b]"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="size-4" />
                    <span>Delete Document</span>
                  </>
                )}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      ) : null}
    </>
  );
}
