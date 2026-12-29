"use client";

import { ArrowRight, RefreshCw, Search } from "lucide-react";
import type { DiffScope } from "@/lib/markdown-diff";
import type { DiffSummaryCounts } from "@/lib/version-diff";
import { cn } from "@/lib/utils";
import type { DiffStatus, VersionNode } from "@/types/centrion";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface VersionDiffToolbarProps {
  prefix: string;
  versions: VersionNode[];
  sourceId: string;
  targetId: string;
  scope: DiffScope;
  compareMode: "ssot" | "markdown";
  statusFilter: "ALL" | DiffStatus;
  counts: DiffSummaryCounts;
  showAllLines: boolean;
  searchQuery: string;
  isComparing: boolean;
  onSourceChange: (id: string) => void;
  onTargetChange: (id: string) => void;
  onScopeChange: (scope: DiffScope) => void;
  onStatusFilterChange: (status: "ALL" | DiffStatus) => void;
  onShowAllLinesChange: (showAll: boolean) => void;
  onSearchChange: (value: string) => void;
  onRecalculate: () => void;
}

export function VersionDiffToolbar({
  prefix,
  versions,
  sourceId,
  targetId,
  scope,
  compareMode,
  statusFilter,
  counts,
  showAllLines,
  searchQuery,
  isComparing,
  onSourceChange,
  onTargetChange,
  onScopeChange,
  onStatusFilterChange,
  onShowAllLinesChange,
  onSearchChange,
  onRecalculate,
}: VersionDiffToolbarProps) {
  const toggleStatus = (target: DiffStatus) =>
    onStatusFilterChange(statusFilter === target ? "ALL" : target);

  return (
    <Card className="flex flex-col gap-3 rounded-[10px] border border-centrion-line bg-white px-4 py-3 shadow-none">
      {/* Row 1: All Lines / Changes Only toggle + clickable status counters */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="inline-flex w-fit items-center rounded-[8px] border border-centrion-line bg-[#f1f5f9] p-0.5">
          {(
            [
              [true, "All Lines"],
              [false, "Changes Only"],
            ] as const
          ).map(([val, label]) => (
            <button
              key={label}
              type="button"
              disabled={isComparing}
              onClick={() => onShowAllLinesChange(val)}
              className={cn(
                "rounded-[6px] px-3 py-1 text-[12px] font-semibold transition-colors",
                showAllLines === val
                  ? "bg-centrion-primary text-white"
                  : "text-[#475569] hover:text-centrion-primary"
              )}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Clickable status filter counters */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => toggleStatus("added")}
            className={cn(
              "h-7 rounded-full border px-3 text-[12px] font-semibold transition-all",
              statusFilter === "added"
                ? "border-[#15803d] bg-[#15803d] text-white"
                : "border-[#bbf7d0] bg-[#dcfce7] text-[#15803d] hover:border-[#15803d]"
            )}
          >
            + {counts.added} Added
          </button>
          <button
            type="button"
            onClick={() => toggleStatus("modified")}
            className={cn(
              "h-7 rounded-full border px-3 text-[12px] font-semibold transition-all",
              statusFilter === "modified"
                ? "border-[#b45309] bg-[#b45309] text-white"
                : "border-[#fde68a] bg-[#fef3c7] text-[#b45309] hover:border-[#b45309]"
            )}
          >
            ~ {counts.modified} Modified
          </button>
          <button
            type="button"
            onClick={() => toggleStatus("breaking")}
            className={cn(
              "h-7 rounded-full border px-3 text-[12px] font-semibold transition-all",
              statusFilter === "breaking"
                ? "border-[#b91c1c] bg-[#b91c1c] text-white"
                : "border-[#fecaca] bg-[#fee2e2] text-[#b91c1c] hover:border-[#b91c1c]"
            )}
          >
            ! {counts.breaking}{" "}
            {compareMode === "ssot" ? "Deprecated / Replaced" : "Removed"}
          </button>
          <span className="pl-1 text-[12.5px] font-medium text-[#64748b]">
            ({counts.unchanged} unchanged)
          </span>
        </div>
      </div>

      {/* Row 2: Version pickers & view actions */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-centrion-line/70 pt-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-[12.5px] font-medium text-[#64748b]">
              Source
            </span>
            <Select
              value={sourceId}
              onValueChange={onSourceChange}
              disabled={isComparing}
            >
              <SelectTrigger className="h-9 w-[124px] rounded-[8px] border-centrion-line bg-white text-[13px] font-semibold text-centrion-primary">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {versions.map((v) => (
                  <SelectItem key={v.id} value={v.id}>
                    {prefix} {v.version}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <ArrowRight
            aria-hidden="true"
            className="size-4 shrink-0 text-centrion-primary/60"
          />

          <div className="flex items-center gap-1.5">
            <span className="text-[12.5px] font-medium text-[#64748b]">
              Target
            </span>
            <Select
              value={targetId}
              onValueChange={onTargetChange}
              disabled={isComparing}
            >
              <SelectTrigger className="h-9 w-[124px] rounded-[8px] border-centrion-line bg-white text-[13px] font-semibold text-centrion-primary">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {versions.map((v) => (
                  <SelectItem key={v.id} value={v.id}>
                    {prefix} {v.version}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        <div className="flex flex-1 flex-wrap items-center justify-end gap-2">
          <div className="relative w-full sm:max-w-[340px]">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Filter REQ-xxxx, source ref, section, atau isi..."
              className="h-9 rounded-[8px] border-centrion-line bg-[#fcfdff] pl-9 text-[13.5px] placeholder:text-slate-400 focus-visible:border-centrion-primary focus-visible:ring-centrion-primary/20"
            />
          </div>

          {compareMode !== "ssot" ? (
            <>
              <div className="inline-flex w-fit items-center rounded-[8px] border border-centrion-line bg-[#f1f5f9] p-0.5">
                <button
                  type="button"
                  disabled={isComparing}
                  onClick={() => onScopeChange("business_requirement")}
                  className={cn(
                    "rounded-[6px] px-3 py-1.5 text-[12px] font-semibold transition-colors",
                    scope === "business_requirement"
                      ? "bg-centrion-primary text-white"
                      : "text-[#475569] hover:text-centrion-primary"
                  )}
                >
                  Business Req
                </button>
                <button
                  type="button"
                  disabled={isComparing}
                  onClick={() => onScopeChange("all")}
                  className={cn(
                    "rounded-[6px] px-3 py-1.5 text-[12px] font-semibold transition-colors",
                    scope === "all"
                      ? "bg-centrion-primary text-white"
                      : "text-[#475569] hover:text-centrion-primary"
                  )}
                >
                  All Sections
                </button>
              </div>

              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={isComparing || sourceId === targetId}
                onClick={onRecalculate}
                className="h-9 gap-1.5 rounded-[8px] border-centrion-sky/70 bg-white px-3 text-[12.5px] font-semibold text-centrion-primary hover:bg-[#eff6ff]"
              >
                <RefreshCw
                  className={cn("size-3.5", isComparing && "animate-spin")}
                />
                <span>{isComparing ? "Comparing..." : "Recalculate"}</span>
              </Button>
            </>
          ) : null}
        </div>
      </div>
    </Card>
  );
}
