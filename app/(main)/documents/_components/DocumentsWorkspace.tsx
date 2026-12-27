"use client";

import * as React from "react";
import { Check, Eye, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type { ProjectCapabilities } from "@/lib/rbac";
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
import { UploadPdfDialog } from "./UploadPdfDialog";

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

  const selectedDoc = React.useMemo(
    () => documents.find((doc) => doc.id === selectedId) ?? null,
    [documents, selectedId]
  );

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
    toast.success(`Saved ${selectedDoc.filename} (mock).`);
  }

  function handleDelete() {
    if (!capabilities.canDeleteDocument || !selectedDoc) return;
    const removedName = selectedDoc.filename;
    const remaining = documents.filter((doc) => doc.id !== selectedDoc.id);
    setDocuments(remaining);
    setSelectedId(remaining[0]?.id ?? null);
    setDraftMarkdown(remaining[0]?.markdown ?? "");
    toast.success(`Removed ${removedName} from workspace (mock).`);
  }

  function handleUploadCreated(doc: DocumentItem) {
    if (!capabilities.canUploadDocument) return;
    setDocuments((prev) => [doc, ...prev]);
    setFilter("ALL");
    setSearchQuery("");
    setSelectedId(doc.id);
    setDraftMarkdown(doc.markdown);
    setMode("preview");
    toast.success(`Converted ${doc.sourcePdf} → ${doc.filename} (mock).`);
  }

  return (
    <>
      <Card className="overflow-hidden rounded-[12px] border border-centrion-line bg-white py-0 shadow-none">
        <div className="flex min-h-[calc(100vh-195px)] flex-col md:flex-row">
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

          <div className="flex min-w-0 flex-1 flex-col">
            {selectedDoc ? (
              <>
                {/* Editor Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-centrion-line px-5 py-3.5">
                  <p className="truncate font-heading text-[16.5px] font-bold text-centrion-primary">
                    {selectedDoc.filename}
                  </p>

                  {capabilities.canEditDocument ||
                  capabilities.canDeleteDocument ? (
                    <div className="flex flex-wrap items-center gap-2">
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
                  ) : null}
                </div>

                {/* Body: Preview or Markdown Editor */}
                <div className="flex-1 overflow-y-auto bg-white">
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
