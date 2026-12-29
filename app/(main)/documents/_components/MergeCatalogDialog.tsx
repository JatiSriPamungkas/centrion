"use client";

import * as React from "react";
import {
  AlertCircle,
  GitMerge,
  Loader2,
  Sparkles,
  X,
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
  DialogClose,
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
  SelectSeparator,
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
      <DialogContent
        showCloseButton={false}
        className="flex max-h-[88vh] min-w-0 flex-col gap-0 overflow-hidden rounded-[16px] border border-centrion-line bg-white p-0 shadow-xl sm:max-w-[820px]"
      >
        <DialogHeader className="flex flex-row items-start justify-between gap-4 border-b border-centrion-line/70 px-6 py-5">
          <div className="flex min-w-0 flex-1 items-start gap-3.5">
            <div className="flex size-10 shrink-0 items-center justify-center rounded-[10px] border border-centrion-sky/40 bg-[#eff6ff] text-centrion-primary">
              <GitMerge className="size-5" />
            </div>
            <div className="min-w-0 flex-1 space-y-1 text-left">
              <DialogTitle className="font-heading text-[18px] leading-tight font-bold text-centrion-primary">
                Merge ke Living SSOT Catalog
              </DialogTitle>
              <DialogDescription className="text-[13px] leading-snug text-slate-500">
                {preview ? (
                  <>
                    <strong className="font-semibold text-centrion-deep">
                      {preview.filename}
                    </strong>{" "}
                    <span className="inline-flex items-center rounded-[5px] bg-[#eff6ff] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-centrion-primary">
                      {preview.kind} {preview.versionLabel}
                    </span>{" "}
                    — tiap item diberi ID unik{" "}
                    <code className="rounded bg-slate-100 px-1 py-0.5 font-mono text-[11.5px] text-centrion-deep">
                      {prefix}-xxxx
                    </code>{" "}
                    dengan jejak <code className="font-mono text-[11.5px]">sourceRef</code>.
                  </>
                ) : (
                  "Menyiapkan daftar requirement dari dokumen..."
                )}
              </DialogDescription>
            </div>
          </div>
          <DialogClose asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              disabled={committing}
              className="shrink-0 rounded-[8px] text-slate-400 hover:bg-slate-100 hover:text-centrion-primary"
            >
              <X className="size-4" />
              <span className="sr-only">Close</span>
            </Button>
          </DialogClose>
        </DialogHeader>

        {loading || !preview ? (
          <div className="flex flex-col items-center justify-center gap-2.5 px-6 py-16 text-[13.5px] text-slate-500">
            <Loader2 className="size-6 animate-spin text-centrion-primary" />
            <span>Menganalisis requirement dari Markdown...</span>
          </div>
        ) : (
          <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-4 overflow-hidden px-6 py-5">
            {error || hasDuplicateMapping ? (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-[10px] border border-[#fecaca] bg-[#fef2f2] px-3.5 py-2.5 text-[13px] text-[#b91c1c]"
              >
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>
                  {error ??
                    `Ada lebih dari satu item yang mengarah ke ID ${prefix}-xxxx yang sama. Pilih hanya satu item untuk update ID tersebut.`}
                </span>
              </div>
            ) : null}

            {/* Revision mode selector */}
            <div className="grid shrink-0 gap-3 sm:grid-cols-2">
              {(
                [
                  {
                    mode: "BASELINE" as const,
                    title: "Baseline",
                    tag: "Titik Nol / Revamp",
                    desc: "Jadikan dokumen ini acuan awal katalog aktif (item baseline sebelumnya ditandai deprecated, riwayat tetap aman).",
                  },
                  {
                    mode: "INCREMENTAL" as const,
                    title: "Incremental",
                    tag: "CR / Project Baru",
                    desc: "Tambahkan item baru & perbarui item yang dipilih tanpa menghapus requirement lama yang tidak disebut.",
                  },
                ] as const
              ).map((opt) => {
                const active = revisionMode === opt.mode;
                return (
                  <button
                    key={opt.mode}
                    type="button"
                    onClick={() => setRevisionMode(opt.mode)}
                    className={cn(
                      "flex flex-col gap-1.5 rounded-[12px] border p-3.5 text-left transition-all",
                      active
                        ? "border-centrion-primary bg-[#eff6ff]/80 ring-1 ring-centrion-primary/20"
                        : "border-centrion-line bg-white hover:border-centrion-sky hover:bg-[#f8fbff]"
                    )}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-heading text-[14.5px] font-bold text-centrion-primary">
                          {opt.title}
                        </span>
                        <span className="rounded-[5px] bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-centrion-line/80">
                          {opt.tag}
                        </span>
                      </div>
                      <span
                        aria-hidden="true"
                        className={cn(
                          "flex size-4 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
                          active
                            ? "border-centrion-primary bg-centrion-primary"
                            : "border-slate-300 bg-white"
                        )}
                      >
                        {active ? (
                          <span className="size-1.5 rounded-full bg-white" />
                        ) : null}
                      </span>
                    </div>
                    <p className="text-[12px] leading-snug text-slate-600">
                      {opt.desc}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Summary counts */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-[10px] border border-centrion-line/80 bg-[#f8f9ff] px-3.5 py-2.5">
              <div className="flex flex-wrap items-center gap-2 text-[12px]">
                <Badge
                  variant="outline"
                  className="h-6 rounded-full border-centrion-sky/60 bg-white px-2.5 font-semibold text-centrion-primary"
                >
                  {preview.candidates.length} item diekstrak
                </Badge>
                <Badge
                  variant="outline"
                  className="h-6 rounded-full border-[#bbf7d0] bg-[#dcfce7] px-2.5 font-semibold text-[#15803d]"
                >
                  + {newCount} Baru ({prefix}-xxxx)
                </Badge>
                {revisionMode === "INCREMENTAL" ? (
                  <Badge
                    variant="outline"
                    className="h-6 rounded-full border-[#fde68a] bg-[#fef3c7] px-2.5 font-semibold text-[#b45309]"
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
                    className="h-8 gap-1.5 rounded-[8px] border-centrion-amber bg-[#fffbeb] px-3 text-[12px] font-semibold text-[#92400e] hover:bg-[#fef3c7]"
                  >
                    <Sparkles className="size-3.5" />
                    <span>Terapkan {suggestedCount} saran</span>
                  </Button>
                  {mappedUpdateCount > 0 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={handleClearMappings}
                      className="h-8 rounded-[8px] px-2.5 text-[12px] font-medium text-slate-500 hover:bg-white hover:text-centrion-primary"
                    >
                      Reset
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>

            {/* Mapping preview list */}
            {revisionMode === "INCREMENTAL" &&
            preview.existingRequirements.length > 0 ? (
              <div className="min-h-0 min-w-0 flex-1 overflow-y-auto rounded-[11px] border border-centrion-line bg-white">
                <table className="w-full table-fixed text-left text-[12.5px]">
                  <thead className="sticky top-0 z-10 border-b border-centrion-line bg-[#f8f9ff] text-[12px] font-bold text-centrion-primary">
                    <tr>
                      <th className="w-[108px] px-4 py-2.5">Source Ref</th>
                      <th className="px-3 py-2.5">Title</th>
                      <th className="w-[290px] px-4 py-2.5">Aksi Merge</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-centrion-line/70">
                    {preview.candidates.slice(0, 120).map((cand) => {
                      const val = mappingMap[cand.candidateKey] ?? NEW_VALUE;
                      const isUpdating = val !== NEW_VALUE;
                      const options = preview.existingRequirements;
                      return (
                        <tr
                          key={cand.candidateKey}
                          className={cn(
                            "transition-colors",
                            isUpdating
                              ? "bg-[#fffbeb]/45 hover:bg-[#fffbeb]/70"
                              : "bg-white hover:bg-[#f8fbff]"
                          )}
                        >
                          <td className="px-4 py-2.5 align-middle font-mono text-[11.5px] font-semibold break-all text-centrion-deep">
                            {cand.sourceRef}
                          </td>
                          <td className="min-w-0 px-3 py-2.5 align-middle">
                            <p className="truncate font-semibold text-[#1e293b]" title={cand.title}>
                              {cand.title}
                            </p>
                            {cand.suggestedMatchCode ? (
                              <p
                                className="mt-0.5 truncate text-[11.5px] text-[#92400e]"
                                title={`Mirip ${cand.suggestedMatchCode} (${cand.suggestedScore}%): ${cand.suggestedMatchTitle}`}
                              >
                                Mirip{" "}
                                <span className="font-mono font-semibold">
                                  {cand.suggestedMatchCode}
                                </span>{" "}
                                ({cand.suggestedScore}%):{" "}
                                {cand.suggestedMatchTitle}
                              </p>
                            ) : null}
                          </td>
                          <td className="px-4 py-2.5 align-middle">
                            <Select
                              value={val}
                              onValueChange={(nextVal) =>
                                setMappingMap((prev) => ({
                                  ...prev,
                                  [cand.candidateKey]: nextVal,
                                }))
                              }
                            >
                              <SelectTrigger
                                className={cn(
                                  "h-9 w-full min-w-0 rounded-[8px] px-2.5 text-[12px] transition-colors data-[size=default]:h-9",
                                  isUpdating
                                    ? "border-centrion-amber/70 bg-white text-[#92400e]"
                                    : "border-centrion-line bg-white text-centrion-deep"
                                )}
                              >
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent
                                position="popper"
                                sideOffset={4}
                                align="end"
                                className="max-h-[240px] w-(--radix-select-trigger-width) rounded-[10px] border border-centrion-line bg-white p-1.5 shadow-lg ring-0 [&_[data-position=popper]]:h-auto [&_[data-position=popper]]:max-h-[228px]"
                              >
                                <SelectItem
                                  value={NEW_VALUE}
                                  className="cursor-pointer rounded-[7px] py-1.5 pr-8 pl-2 text-[12px] font-semibold text-[#15803d] focus:bg-[#f0fdf4] focus:text-[#15803d]"
                                >
                                  <span className="flex min-w-0 items-center gap-1.5">
                                    <span className="inline-flex shrink-0 items-center rounded-[4px] bg-[#dcfce7] px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-[#15803d]">
                                      + NEW
                                    </span>
                                    <span className="truncate">
                                      Tambah baru ({prefix}-xxxx)
                                    </span>
                                  </span>
                                </SelectItem>
                                {options.length > 0 ? (
                                  <SelectSeparator className="mx-1 my-1 bg-centrion-line/70" />
                                ) : null}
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
                                      className="cursor-pointer rounded-[7px] py-1.5 pr-8 pl-2 text-[12px] text-centrion-deep focus:bg-[#eff6ff] focus:text-centrion-primary"
                                    >
                                      <span className="flex min-w-0 items-center gap-1.5">
                                        <span className="inline-flex shrink-0 items-center rounded-[4px] bg-[#fef3c7] px-1.5 py-0.5 font-mono text-[10.5px] font-bold text-[#b45309]">
                                          {opt.ssotCode}
                                        </span>
                                        <span className="truncate font-medium">
                                          {opt.title}
                                          {takenByOther ? " (dipakai)" : ""}
                                        </span>
                                      </span>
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
                  <p className="border-t border-centrion-line bg-[#f8f9ff] px-4 py-2 text-center text-[11.5px] text-slate-500">
                    Menampilkan 120 dari {preview.candidates.length} item —
                    sisanya otomatis ditambahkan sebagai requirement baru.
                  </p>
                ) : null}
              </div>
            ) : (
              <div className="rounded-[11px] border border-dashed border-centrion-line bg-[#f8faff] px-5 py-7 text-center text-[13px] text-slate-600">
                Seluruh{" "}
                <strong className="font-semibold text-centrion-deep">
                  {preview.candidates.length}
                </strong>{" "}
                item akan diberi ID unik{" "}
                <code className="rounded bg-white px-1.5 py-0.5 font-mono text-[12px] font-semibold text-centrion-primary ring-1 ring-centrion-line">
                  {prefix}-0001
                </code>
                … dan disimpan sebagai{" "}
                <strong className="font-semibold text-centrion-primary">
                  {revisionMode === "BASELINE" ? "Baseline" : "Incremental"}
                </strong>{" "}
                ke Living SSOT Catalog.
              </div>
            )}
          </div>
        )}

        <DialogFooter className="m-0 shrink-0 flex-col-reverse gap-2.5 rounded-none border-t border-centrion-line/70 bg-[#f8f9ff] px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
          <span className="hidden text-[12px] text-slate-500 sm:inline">
            {preview ? (
              <>
                Mode:{" "}
                <strong className="font-semibold text-centrion-deep">
                  {revisionMode === "BASELINE" ? "Baseline" : "Incremental"}
                </strong>{" "}
                · {newCount} baru
                {revisionMode === "INCREMENTAL"
                  ? `, ${mappedUpdateCount} update`
                  : ""}
              </>
            ) : null}
          </span>
          <div className="flex items-center justify-end gap-2.5">
            <Button
              type="button"
              variant="outline"
              disabled={committing}
              onClick={() => onOpenChange(false)}
              className="h-10 rounded-[9px] border-centrion-line bg-white px-4 text-[13.5px] font-semibold text-centrion-deep hover:bg-slate-50"
            >
              Cancel
            </Button>
            <Button
              type="button"
              disabled={loading || !preview || committing || hasDuplicateMapping}
              onClick={handleConfirm}
              className="h-10 gap-2 rounded-[9px] bg-centrion-primary px-5 text-[13.5px] font-semibold text-white hover:bg-centrion-primary-hover disabled:opacity-50"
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
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
