"use client";

import * as React from "react";
import {
  AlertCircle,
  GitMerge,
  Loader2,
  Sparkles,
} from "lucide-react";
import type { MergePreviewResult } from "@/lib/ssot-service";
import { cn } from "@/lib/utils";
import type {
  DocumentRevisionMode,
  MergeMappingInput,
} from "@/types/centrion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface MergeCatalogDialogProps {
  open: boolean;
  preview: MergePreviewResult | null;
  loading: boolean;
  onOpenChange: (open: boolean) => void;
  onCommit: (input: {
    id: string;
    revisionMode: DocumentRevisionMode;
    mappings: MergeMappingInput[];
  }) => Promise<string | null>;
}

const NEW_VALUE = "__NEW__";

export function MergeCatalogDialog({
  open,
  preview,
  loading,
  onOpenChange,
  onCommit,
}: MergeCatalogDialogProps) {
  const [revisionMode, setRevisionMode] =
    React.useState<DocumentRevisionMode>(
      preview?.suggestedMode ?? "BASELINE"
    );
  const [mappingMap, setMappingMap] = React.useState<Record<string, string>>(
    {}
  );
  const [committing, setCommitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  const suggestedCount = React.useMemo(
    () =>
      preview
        ? preview.candidates.filter((c) => Boolean(c.suggestedMatchId)).length
        : 0,
    [preview]
  );

  const mappedUpdateCount = React.useMemo(() => {
    if (revisionMode !== "INCREMENTAL") return 0;
    return Object.values(mappingMap).filter((v) => v && v !== NEW_VALUE).length;
  }, [revisionMode, mappingMap]);

  const claimedByCandidate = React.useMemo(() => {
    const byTarget = new Map<string, string[]>();
    if (revisionMode !== "INCREMENTAL") return byTarget;
    for (const [candKey, targetId] of Object.entries(mappingMap)) {
      if (!targetId || targetId === NEW_VALUE) continue;
      const list = byTarget.get(targetId) ?? [];
      list.push(candKey);
      byTarget.set(targetId, list);
    }
    return byTarget;
  }, [revisionMode, mappingMap]);

  const hasDuplicateMapping = React.useMemo(
    () => Array.from(claimedByCandidate.values()).some((list) => list.length > 1),
    [claimedByCandidate]
  );

  const newCount = preview
    ? Math.max(0, preview.candidates.length - mappedUpdateCount)
    : 0;

  function handleApplySuggestions() {
    if (!preview) return;
    const next: Record<string, string> = {};
    for (const c of preview.candidates) {
      if (c.suggestedMatchId) {
        next[c.candidateKey] = c.suggestedMatchId;
      }
    }
    setMappingMap(next);
  }

  function handleClearMappings() {
    setMappingMap({});
  }

  async function handleConfirm() {
    if (!preview || committing) return;
    setCommitting(true);
    setError(null);

    const mappings: MergeMappingInput[] = preview.candidates.map((cand) => {
      const selected = mappingMap[cand.candidateKey];
      return {
        candidateKey: cand.candidateKey,
        targetRequirementId:
          revisionMode === "INCREMENTAL" && selected && selected !== NEW_VALUE
            ? selected
            : null,
      };
    });

    const errMsg = await onCommit({
      id: preview.documentId,
      revisionMode,
      mappings,
    });
    setCommitting(false);

    if (errMsg) {
      setError(errMsg);
      return;
    }
    onOpenChange(false);
  }

  const prefix = preview?.kind === "TD" ? "TDR" : "REQ";

  return (
    <Dialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!committing) onOpenChange(nextOpen);
      }}
    >
      <DialogContent className="flex max-h-[86vh] flex-col sm:max-w-[780px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 font-heading text-centrion-primary">
            <GitMerge className="size-5" />
            <span>Merge ke Living SSOT Catalog</span>
          </DialogTitle>
          <DialogDescription>
            {preview ? (
              <>
                <strong className="text-[#1e293b]">{preview.filename}</strong>{" "}
                ({preview.kind} {preview.versionLabel}) — setiap item otomatis
                mendapat ID unik Centrion (<code>{prefix}-xxxx</code>) dengan
                jejak <code>sourceRef</code> ke ID asli PDF.
              </>
            ) : (
              "Menyiapkan daftar requirement dari dokumen..."
            )}
          </DialogDescription>
        </DialogHeader>

        {loading || !preview ? (
          <div className="flex items-center justify-center gap-2 py-12 text-[14px] text-muted-foreground">
            <Loader2 className="size-5 animate-spin text-centrion-primary" />
            <span>Menganalisis requirement dari Markdown...</span>
          </div>
        ) : (
          <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-hidden">
            {error || hasDuplicateMapping ? (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-[9px] border border-[#fecaca] bg-[#fef2f2] px-3.5 py-2.5 text-[13px] text-[#b91c1c]"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>
                  {error ??
                    "Ada lebih dari satu item yang mengarah ke ID REQ-xxxx yang sama. Pilih hanya satu item untuk update ID tersebut."}
                </span>
              </div>
            ) : null}

            {/* Revision mode selector */}
            <div className="grid gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setRevisionMode("BASELINE")}
                className={cn(
                  "rounded-[10px] border p-3.5 text-left transition-colors",
                  revisionMode === "BASELINE"
                    ? "border-centrion-primary bg-[#eff6ff]"
                    : "border-centrion-line bg-white hover:bg-[#f8fbff]"
                )}
              >
                <p className="font-heading text-[14px] font-bold text-centrion-primary">
                  Baseline (Titik Nol / Revamp Total)
                </p>
                <p className="mt-1 text-[12px] leading-snug text-[#475569]">
                  Menjadikan dokumen ini acuan awal katalog aktif (item baseline
                  sebelumnya ditandai deprecated, riwayat tetap aman).
                </p>
              </button>

              <button
                type="button"
                onClick={() => setRevisionMode("INCREMENTAL")}
                className={cn(
                  "rounded-[10px] border p-3.5 text-left transition-colors",
                  revisionMode === "INCREMENTAL"
                    ? "border-centrion-primary bg-[#eff6ff]"
                    : "border-centrion-line bg-white hover:bg-[#f8fbff]"
                )}
              >
                <p className="font-heading text-[14px] font-bold text-centrion-primary">
                  Incremental (CR / Project Baru)
                </p>
                <p className="mt-1 text-[12px] leading-snug text-[#475569]">
                  Menambahkan item baru &amp; memperbarui item yang dipilih
                  tanpa menghapus requirement lama yang tidak disebut.
                </p>
              </button>
            </div>

            {/* Summary counts */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[9px] border border-centrion-line bg-[#f8fbff] px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-2 text-[12.5px]">
                <Badge
                  variant="outline"
                  className="border-centrion-sky/70 bg-white font-semibold text-centrion-primary"
                >
                  {preview.candidates.length} item diekstrak
                </Badge>
                <Badge
                  variant="outline"
                  className="border-[#bbf7d0] bg-[#dcfce7] font-semibold text-[#15803d]"
                >
                  + {newCount} Baru ({prefix}-xxxx)
                </Badge>
                {revisionMode === "INCREMENTAL" ? (
                  <Badge
                    variant="outline"
                    className="border-[#fde68a] bg-[#fef3c7] font-semibold text-[#b45309]"
                  >
                    ~ {mappedUpdateCount} Update lama
                  </Badge>
                ) : null}
              </div>

              {revisionMode === "INCREMENTAL" && suggestedCount > 0 ? (
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleApplySuggestions}
                    className="h-7 gap-1 border-centrion-amber bg-[#fffbeb] px-2.5 text-[11.5px] font-semibold text-[#92400e] hover:bg-[#fef3c7]"
                  >
                    <Sparkles className="size-3" />
                    <span>Terapkan {suggestedCount} saran</span>
                  </Button>
                  {mappedUpdateCount > 0 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleClearMappings}
                      className="h-7 px-2 text-[11.5px] text-[#64748b]"
                    >
                      Reset
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>

            {/* Mapping preview list (shown in INCREMENTAL when existing requirements exist) */}
            {revisionMode === "INCREMENTAL" &&
            preview.existingRequirements.length > 0 ? (
              <div className="min-h-0 flex-1 overflow-y-auto rounded-[9px] border border-centrion-line">
                <table className="w-full text-left text-[12.5px]">
                  <thead className="sticky top-0 z-10 border-b border-centrion-line bg-[#f8f9ff] text-[11.5px] font-bold text-centrion-primary">
                    <tr>
                      <th className="w-[100px] px-3 py-2">Source Ref</th>
                      <th className="w-[82px] px-2 py-2">Bucket</th>
                      <th className="px-2 py-2">Title</th>
                      <th className="w-[260px] px-3 py-2">Aksi Merge</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-centrion-line bg-white">
                    {preview.candidates.slice(0, 120).map((cand) => {
                      const val = mappingMap[cand.candidateKey] ?? NEW_VALUE;
                      const options = preview.existingRequirements.filter(
                        (r) => r.bucket === cand.bucket
                      );
                      return (
                        <tr key={cand.candidateKey}>
                          <td className="px-3 py-2 font-mono text-[11.5px] font-semibold text-centrion-deep">
                            {cand.sourceRef}
                          </td>
                          <td className="px-2 py-2">
                            <span className="rounded-[4px] bg-[#eff6ff] px-1.5 py-0.5 text-[10.5px] font-semibold text-centrion-primary">
                              {cand.bucket}
                            </span>
                          </td>
                          <td className="px-2 py-2">
                            <p className="line-clamp-1 font-medium text-[#1e293b]">
                              {cand.title}
                            </p>
                            {cand.suggestedMatchCode ? (
                              <p className="text-[11px] text-[#92400e]">
                                Mirip {cand.suggestedMatchCode} (
                                {cand.suggestedScore}%):{" "}
                                {cand.suggestedMatchTitle}
                              </p>
                            ) : null}
                          </td>
                          <td className="px-3 py-2">
                            <Select
                              value={val}
                              onValueChange={(nextVal) =>
                                setMappingMap((prev) => ({
                                  ...prev,
                                  [cand.candidateKey]: nextVal,
                                }))
                              }
                            >
                              <SelectTrigger className="h-8 w-full text-[12px]">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value={NEW_VALUE}>
                                  + Tambah baru ({prefix}-xxxx)
                                </SelectItem>
                                {options.map((opt) => {
                                  const owners =
                                    claimedByCandidate.get(opt.id) ?? [];
                                  const takenByOther = owners.some(
                                    (k) => k !== cand.candidateKey
                                  );
                                  return (
                                    <SelectItem
                                      key={opt.id}
                                      value={opt.id}
                                      disabled={takenByOther}
                                    >
                                      ~ Update {opt.ssotCode} (
                                      {opt.title.slice(0, 26)})
                                      {takenByOther ? " — sudah dipakai" : ""}
                                    </SelectItem>
                                  );
                                })}
                              </SelectContent>
                            </Select>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                {preview.candidates.length > 120 ? (
                  <p className="border-t border-centrion-line bg-[#fcfdff] px-3 py-2 text-center text-[11.5px] text-muted-foreground">
                    Menampilkan 120 dari {preview.candidates.length} item —
                    sisanya otomatis ditambahkan sebagai requirement baru.
                  </p>
                ) : null}
              </div>
            ) : (
              <p className="rounded-[9px] border border-dashed border-centrion-line bg-[#fcfdff] px-4 py-5 text-center text-[13px] text-[#475569]">
                Seluruh <strong>{preview.candidates.length}</strong> item akan
                diberi ID unik <code>{prefix}-0001</code>… dan disimpan sebagai{" "}
                <strong>{revisionMode}</strong> ke Living SSOT Catalog.
              </p>
            )}
          </div>
        )}

        <DialogFooter className="pt-2">
          <Button
            type="button"
            variant="outline"
            disabled={committing}
            onClick={() => onOpenChange(false)}
          >
            Cancel
          </Button>
          <Button
            type="button"
            disabled={loading || !preview || committing || hasDuplicateMapping}
            onClick={handleConfirm}
            className="gap-1.5 bg-centrion-primary text-white hover:bg-centrion-primary-hover"
          >
            {committing ? (
              <>
                <Loader2 className="size-4 animate-spin" />
                <span>Merging...</span>
              </>
            ) : (
              <>
                <GitMerge className="size-4" />
                <span>Merge &amp; Mark Ready</span>
              </>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
