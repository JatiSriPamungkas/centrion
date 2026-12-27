import type { DiffRow, DiffStatus } from "@/types/centrion";

export interface ComputedDiffRow {
  row: DiffRow;
  sourceValue: string | null;
  targetValue: string | null;
  status: DiffStatus;
}

export interface DiffSummaryCounts {
  added: number;
  modified: number;
  breaking: number;
  unchanged: number;
}

export function computeDiffRows(
  rows: DiffRow[],
  sourceId: string,
  targetId: string
): { items: ComputedDiffRow[]; counts: DiffSummaryCounts } {
  const counts: DiffSummaryCounts = {
    added: 0,
    modified: 0,
    breaking: 0,
    unchanged: 0,
  };

  const items: ComputedDiffRow[] = rows.map((row) => {
    const sourceValue = row.values[sourceId] ?? null;
    const targetValue = row.values[targetId] ?? null;

    let status: DiffStatus;
    if (sourceValue === targetValue) {
      status = "unchanged";
    } else if (sourceValue === null && targetValue !== null) {
      status = "added";
    } else if (row.statusByTarget?.[targetId]) {
      status = row.statusByTarget[targetId];
    } else if (targetValue && /BREAKING/i.test(targetValue)) {
      status = "breaking";
    } else {
      status = "modified";
    }

    counts[status] += 1;

    return { row, sourceValue, targetValue, status };
  });

  return { items, counts };
}
