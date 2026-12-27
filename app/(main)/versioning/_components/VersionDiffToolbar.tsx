"use client";

import { ArrowLeftRight, Eye, EyeOff } from "lucide-react";
import type { DiffSummaryCounts } from "@/lib/version-diff";
import type { VersionNode } from "@/types/centrion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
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
  counts: DiffSummaryCounts;
  showAllLines: boolean;
  onSourceChange: (id: string) => void;
  onTargetChange: (id: string) => void;
  onSwap: () => void;
  onToggleAllLines: () => void;
}

export function VersionDiffToolbar({
  prefix,
  versions,
  sourceId,
  targetId,
  counts,
  showAllLines,
  onSourceChange,
  onTargetChange,
  onSwap,
  onToggleAllLines,
}: VersionDiffToolbarProps) {
  return (
    <Card className="flex flex-col gap-3 rounded-[10px] border border-centrion-line bg-white px-4 py-3 shadow-none lg:flex-row lg:items-center lg:justify-between">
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
          ! {counts.breaking} Breaking
        </Badge>
        <span className="text-[13px] font-medium text-[#64748b]">
          ({counts.unchanged} unchanged)
        </span>
      </div>

      {/* Version pickers & view toggle */}
      <div className="flex flex-wrap items-center gap-2.5">
        <div className="flex items-center gap-1.5">
          <span className="text-[13px] font-medium text-[#64748b]">Source</span>
          <Select value={sourceId} onValueChange={onSourceChange}>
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
          onClick={onSwap}
          aria-label="Swap source and target versions"
          className="size-9 rounded-[8px] border-centrion-line text-centrion-primary hover:bg-[#eff6ff]"
        >
          <ArrowLeftRight className="size-4" />
        </Button>

        <div className="flex items-center gap-1.5">
          <span className="text-[13px] font-medium text-[#64748b]">Target</span>
          <Select value={targetId} onValueChange={onTargetChange}>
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
      </div>
    </Card>
  );
}
