"use client";

import { ArrowLeftRight, Eye, EyeOff, RefreshCw, Search } from "lucide-react";
import type { DiffScope } from "@/lib/markdown-diff";
import type { DiffSummaryCounts } from "@/lib/version-diff";
import { cn } from "@/lib/utils";
import type { VersionNode } from "@/types/centrion";
import { Badge } from "@/components/ui/badge";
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
  counts: DiffSummaryCounts;
  showAllLines: boolean;
  searchQuery: string;
  isComparing: boolean;
  onSourceChange: (id: string) => void;
  onTargetChange: (id: string) => void;
  onScopeChange: (scope: DiffScope) => void;
  onSwap: () => void;
  onToggleAllLines: () => void;
  onSearchChange: (value: string) => void;
  onRecalculate: () => void;
}

export function VersionDiffToolbar({
  prefix,
  versions,
  sourceId,
  targetId,
  scope,
  counts,
  showAllLines,
  searchQuery,
  isComparing,
  onSourceChange,
  onTargetChange,
  onScopeChange,
  onSwap,
  onToggleAllLines,
  onSearchChange,
  onRecalculate,
}: VersionDiffToolbarProps) {
  return (
    <Card className="flex flex-col gap-3 rounded-[10px] border border-centrion-line bg-white px-4 py-3 shadow-none">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        {/* Diff status counters */}
        <div className="flex flex-wrap items-center gap-2">
          <Badge
            variant="outline"
            className="h-7 rounded-full border-[#bbf7d0] bg-[#dcfce7] px-3 text-[12.5px] font-semibold text-[#15803d]"
          >
            + {counts.added} Added
          </Badge>
          <Badge
            variant="outline"
            className="h-7 rounded-full border-[#fde68a] bg-[#fef3c7] px-3 text-[12.5px] font-semibold text-[#b45309]"
          >
            ~ {counts.modified} Modified
          </Badge>
          <Badge
            variant="outline"
            className="h-7 rounded-full border-[#fecaca] bg-[#fee2e2] px-3 text-[12.5px] font-semibold text-[#b91c1c]"
          >
            ! {counts.breaking} Removed / Breaking
          </Badge>
          <span className="text-[13px] font-medium text-[#64748b]">
            ({counts.unchanged} unchanged)
          </span>
        </div>

        {/* Version pickers & view toggle */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-1.5">
            <span className="text-[13px] font-medium text-[#64748b]">
              Source
            </span>
            <Select
              value={sourceId}
              onValueChange={onSourceChange}
              disabled={isComparing}
            >
              <SelectTrigger className="h-9 w-[124px] rounded-[8px] border-centrion-line bg-white text-[13.5px] font-semibold text-centrion-primary">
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

          <Button
            type="button"
            variant="outline"
            size="icon"
            disabled={isComparing}
            onClick={onSwap}
            aria-label="Swap source and target versions"
            className="size-9 rounded-[8px] border-centrion-line text-centrion-primary hover:bg-[#eff6ff]"
          >
            <ArrowLeftRight className="size-4" />
          </Button>

          <div className="flex items-center gap-1.5">
            <span className="text-[13px] font-medium text-[#64748b]">
              Target
            </span>
            <Select
              value={targetId}
              onValueChange={onTargetChange}
              disabled={isComparing}
            >
              <SelectTrigger className="h-9 w-[124px] rounded-[8px] border-centrion-line bg-white text-[13.5px] font-semibold text-centrion-primary">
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

          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onToggleAllLines}
            className="h-9 gap-1.5 rounded-[8px] border-centrion-line bg-white px-3.5 text-[13px] font-semibold text-[#334155] hover:bg-[#f8f9ff]"
          >
            {showAllLines ? (
              <>
                <Eye className="size-3.5" />
                <span>Show All Lines</span>
              </>
            ) : (
              <>
                <EyeOff className="size-3.5" />
                <span>Changes Only</span>
              </>
            )}
          </Button>

          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isComparing || sourceId === targetId}
            onClick={onRecalculate}
            className="h-9 gap-1.5 rounded-[8px] border-centrion-sky/70 bg-white px-3 text-[13px] font-semibold text-centrion-primary hover:bg-[#eff6ff]"
          >
            <RefreshCw
              className={cn("size-3.5", isComparing && "animate-spin")}
            />
            <span>{isComparing ? "Comparing..." : "Recalculate"}</span>
          </Button>
        </div>
      </div>

      {/* Scope toggle & filter diffs */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
          <Input
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter section, ID, atau isi perubahan..."
            className="h-9 rounded-[8px] border-centrion-line bg-[#fcfdff] pl-9 text-[13.5px] placeholder:text-slate-400 focus-visible:border-centrion-primary focus-visible:ring-centrion-primary/20"
          />
        </div>

        <div className="inline-flex w-fit items-center rounded-[8px] border border-centrion-line bg-[#f1f5f9] p-0.5">
          <button
            type="button"
            disabled={isComparing}
            onClick={() => onScopeChange("business_requirement")}
            className={cn(
              "rounded-[6px] px-3 py-1.5 text-[12.5px] font-semibold transition-colors",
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
              "rounded-[6px] px-3 py-1.5 text-[12.5px] font-semibold transition-colors",
              scope === "all"
                ? "bg-centrion-primary text-white"
                : "text-[#475569] hover:text-centrion-primary"
            )}
          >
            All Sections
          </button>
        </div>
      </div>
    </Card>
  );
}
