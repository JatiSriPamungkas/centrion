import { cn } from "@/lib/utils";
import type { ComputedDiffRow } from "@/lib/version-diff";
import type { DiffStatus, VersionNode } from "@/types/centrion";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface VersionDiffTableProps {
  prefix: string;
  source: VersionNode;
  target: VersionNode;
  rows: ComputedDiffRow[];
  isComparing?: boolean;
  hasFilter?: boolean;
}

const ROW_TARGET_STYLES: Record<DiffStatus, string> = {
  added: "bg-[#f0fdf4] text-[#166534] font-medium",
  modified: "bg-[#fffbeb] text-[#92400e] font-medium",
  breaking: "bg-[#fef2f2] text-[#991b1b] font-semibold",
  unchanged: "bg-white text-[#334155]",
};

const ROW_SOURCE_STYLES: Record<DiffStatus, string> = {
  added: "bg-[#fafdfb] text-[#94a3b8]",
  modified: "bg-[#fffdf5] text-[#334155]",
  breaking: "bg-[#fff8f8] text-[#334155]",
  unchanged: "bg-white text-[#334155]",
};

function renderStatusBadge(status: DiffStatus, isRemoved: boolean) {
  if (status === "added") {
    return (
      <Badge
        variant="outline"
        className="mt-2 h-[22px] rounded-[6px] border-[#bbf7d0] bg-[#dcfce7] px-2.5 text-[11px] font-bold tracking-wide text-[#15803d]"
      >
        + ADDED
      </Badge>
    );
  }
  if (status === "modified") {
    return (
      <Badge
        variant="outline"
        className="mt-2 h-[22px] rounded-[6px] border-[#fde68a] bg-[#fef3c7] px-2.5 text-[11px] font-bold tracking-wide text-[#b45309]"
      >
        ~ MODIFIED
      </Badge>
    );
  }
  if (status === "breaking") {
    return (
      <Badge
        variant="outline"
        className="mt-2 h-[22px] rounded-[6px] border-[#fecaca] bg-[#fee2e2] px-2.5 text-[11px] font-bold tracking-wide text-[#b91c1c]"
      >
        {isRemoved ? "! REMOVED" : "! BREAKING"}
      </Badge>
    );
  }
  return null;
}

export function VersionDiffTable({
  prefix,
  source,
  target,
  rows,
  isComparing = false,
  hasFilter = false,
}: VersionDiffTableProps) {
  return (
    <Card
      className={cn(
        "overflow-hidden rounded-[12px] border border-centrion-line bg-white py-0 shadow-none transition-opacity",
        isComparing && "opacity-65"
      )}
    >
      <Table className="table-fixed">
        <TableHeader className="bg-[#f8f9ff]">
          <TableRow className="border-centrion-line hover:bg-[#f8f9ff]">
            <TableHead className="w-[260px] px-5 py-3.5 text-[14px] font-bold text-centrion-primary">
              Section / Field
            </TableHead>
            <TableHead className="border-l border-centrion-line px-5 py-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[14px] font-bold text-[#334155]">
                  {prefix} {source.version} (Source)
                </span>
                <span className="font-sans text-[12px] font-normal text-[#64748b]">
                  {source.isoDate}
                </span>
              </div>
            </TableHead>
            <TableHead className="border-l border-centrion-line px-5 py-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[14px] font-bold text-centrion-primary">
                  {prefix} {target.version} (Target)
                </span>
                <span className="font-sans text-[12px] font-normal text-[#64748b]">
                  {target.isoDate}
                </span>
              </div>
            </TableHead>
          </TableRow>
        </TableHeader>

        <TableBody>
          {rows.length > 0 ? (
            rows.map(({ row, sourceValue, targetValue, status }) => {
              const isRemoved = sourceValue !== null && targetValue === null;
              return (
                <TableRow
                  key={row.id}
                  className="border-centrion-line hover:bg-transparent"
                >
                  <TableCell className="whitespace-normal break-words bg-white px-5 py-4 align-top">
                    <p className="text-[11px] font-semibold tracking-wider text-[#64748b] uppercase">
                      {row.category}
                    </p>
                    <p className="mt-1 font-heading text-[14.5px] font-bold text-centrion-primary">
                      {row.field}
                    </p>
                    {renderStatusBadge(status, isRemoved)}
                  </TableCell>

                  <TableCell
                    className={cn(
                      "whitespace-normal border-l border-centrion-line px-5 py-4 align-top text-[13.5px] leading-relaxed",
                      ROW_SOURCE_STYLES[status]
                    )}
                  >
                    <div className="max-h-[280px] overflow-y-auto whitespace-pre-wrap break-words pr-1">
                      {sourceValue ?? row.emptyLabel ?? "— (Not present)"}
                    </div>
                  </TableCell>

                  <TableCell
                    className={cn(
                      "whitespace-normal border-l border-centrion-line px-5 py-4 align-top text-[13.5px] leading-relaxed",
                      ROW_TARGET_STYLES[status]
                    )}
                  >
                    <div className="max-h-[280px] overflow-y-auto whitespace-pre-wrap break-words pr-1">
                      {targetValue ?? row.emptyLabel ?? "— (Removed)"}
                    </div>
                  </TableCell>
                </TableRow>
              );
            })
          ) : (
            <TableRow>
              <TableCell
                colSpan={3}
                className="h-24 text-center text-[13px] text-muted-foreground"
              >
                {hasFilter
                  ? "Tidak ada baris perubahan yang cocok dengan filter."
                  : `No differences between ${prefix} ${source.version} and ${prefix} ${target.version}.`}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
    </Card>
  );
}
