"use client";

import * as React from "react";
import { AlertCircle, Loader2, Save } from "lucide-react";
import { getDescendantDocumentIds } from "@/lib/document-helpers";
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
import { ParentVersionSelect } from "./ParentVersionSelect";

interface EditDocumentDialogProps {
  open: boolean;
  document: DocumentItem | null;
  documents: Pick<
    DocumentItem,
    "id" | "kind" | "versionLabel" | "title" | "previousDocumentId"
  >[];
  onOpenChange: (open: boolean) => void;
  onSave: (input: {
    id: string;
    title: string;
    versionLabel: string;
    kind: DocumentKind;
    previousDocumentId: string | null;
  }) => Promise<string | null>;
}

export function EditDocumentDialog({
  open,
  document,
  documents,
  onOpenChange,
  onSave,
}: EditDocumentDialogProps) {
  const [title, setTitle] = React.useState(document?.title ?? "");
  const [versionLabel, setVersionLabel] = React.useState(
    document?.versionLabel ?? ""
  );
  const [kind, setKind] = React.useState<DocumentKind>(document?.kind ?? "FD");
  const [parentId, setParentId] = React.useState<string>(
    document?.previousDocumentId ?? "none"
  );
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const descendantIds = React.useMemo(
    () =>
      document
        ? getDescendantDocumentIds(documents, document.id)
        : new Set<string>(),
    [documents, document]
  );

  const parentOptions = React.useMemo(
    () =>
      documents.filter(
        (doc) =>
          doc.kind === kind &&
          doc.id !== document?.id &&
          !descendantIds.has(doc.id)
      ),
    [documents, kind, document?.id, descendantIds]
  );

  const validParentId =
    parentId !== "none" && parentOptions.some((doc) => doc.id === parentId)
      ? parentId
      : "none";

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!document || saving) return;

    const cleanTitle = title.trim();
    const cleanVersion = versionLabel.trim();
    if (!cleanTitle) {
      setError("Judul dokumen wajib diisi.");
      return;
    }
    if (!cleanVersion) {
      setError("Label versi wajib diisi.");
      return;
    }

    setSaving(true);
    setError(null);
    const errMsg = await onSave({
      id: document.id,
      title: cleanTitle,
      versionLabel: cleanVersion,
      kind,
      previousDocumentId: validParentId === "none" ? null : validParentId,
    });
    setSaving(false);

    if (errMsg) {
      setError(errMsg);
      return;
    }
    onOpenChange(false);
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!saving) onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle className="font-heading text-centrion-primary">
            Edit Document Info
          </DialogTitle>
          <DialogDescription className="truncate">
            {document?.filename}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="min-w-0 space-y-4">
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
            <Label htmlFor="edit-doc-title">Title</Label>
            <Input
              id="edit-doc-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={255}
              placeholder="Document title"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Document Type</Label>
              <Select
                value={kind}
                onValueChange={(value) => {
                  const nextKind = value as DocumentKind;
                  setKind(nextKind);
                  if (
                    parentId !== "none" &&
                    !documents.some(
                      (doc) => doc.id === parentId && doc.kind === nextKind
                    )
                  ) {
                    setParentId("none");
                  }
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
              <Label htmlFor="edit-doc-version">Version Label</Label>
              <Input
                id="edit-doc-version"
                value={versionLabel}
                onChange={(e) => setVersionLabel(e.target.value)}
                maxLength={50}
                placeholder="v2.3"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label>
              Based on / Parent Version{" "}
              <span className="font-normal text-muted-foreground">
                (opsional)
              </span>
            </Label>
            <ParentVersionSelect
              value={validParentId}
              onValueChange={setParentId}
              kind={kind}
              options={parentOptions}
            />
            <p className="text-[11.5px] text-muted-foreground">
              Dokumen dengan parent sama tampil berdampingan di alur Document
              Version Dashboard.
            </p>
          </div>

          <DialogFooter className="pt-2">
            <Button
              type="button"
              variant="outline"
              disabled={saving}
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="gap-1.5 bg-centrion-primary text-white hover:bg-centrion-primary-hover"
            >
              {saving ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <Save className="size-4" />
                  <span>Save Info</span>
                </>
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
