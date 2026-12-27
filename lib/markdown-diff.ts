import type { DiffStatus } from "@/types/centrion";

export type DiffScope = "business_requirement" | "all";

export interface MarkdownDiffEntry {
  key: string;
  category: string;
  field: string;
  sourceValue: string | null;
  targetValue: string | null;
  emptyLabel: string | null;
  status: DiffStatus;
}

export interface MarkdownDiffResult {
  entries: MarkdownDiffEntry[];
  counts: {
    added: number;
    modified: number;
    breaking: number;
    unchanged: number;
  };
  scopeApplied: DiffScope;
}

interface ParsedUnit {
  key: string;
  category: string;
  field: string;
  displayValue: string;
  compareValue: string;
  order: number;
}

const REQUIREMENT_ID_REGEX = /^[A-Z]{1,6}[_-]?\d{1,5}$/i;
const IMAGE_PLACEHOLDER_REGEX = /^>\s*\*\*\[Gambar\s*\/\s*Mockup UI[^\]]*\]\*\*/i;
const BUSINESS_REQ_HEADING_REGEX =
  /\b(?:business\s+requirements?|kebutuhan\s+bisnis)\b/i;
const FUNCTIONAL_REQ_HEADING_REGEX =
  /\b(?:functional\s+requirements?|spesifikasi\s+fungsional)\b/i;
const MAX_DISPLAY_CHARS = 1400;

function stripFrontmatter(markdown: string): string {
  const normalized = markdown.replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) return normalized;
  const endIdx = normalized.indexOf("\n---\n", 4);
  if (endIdx === -1) return normalized;
  return normalized.slice(endIdx + 5).trimStart();
}

function sliceSectionByRegex(
  body: string,
  headingRegex: RegExp
): { content: string; found: boolean } {
  const lines = body.split("\n");
  let start = -1;
  let rootLevel = 0;
  let rootMajor: number | null = null;
  let end = lines.length;

  for (let i = 0; i < lines.length; i += 1) {
    const hm = lines[i].trim().match(/^(#{1,4})\s+(.+)$/);
    if (!hm) continue;
    const level = hm[1].length;
    const text = hm[2].replace(/\*\*/g, "").trim();
    const numMatch = text.match(/^(\d+)(?:\.\d+)*\.?\s*/);
    const major = numMatch ? Number.parseInt(numMatch[1], 10) : null;

    if (start === -1) {
      if (headingRegex.test(text)) {
        start = i;
        rootLevel = level;
        rootMajor = major;
      }
      continue;
    }

    // Stop when entering the next major chapter (e.g. "7. Appendix") or a higher heading level
    if (
      (rootMajor !== null && major !== null && major !== rootMajor) ||
      level < rootLevel
    ) {
      end = i;
      break;
    }
  }

  if (start === -1) {
    return { content: body, found: false };
  }
  return { content: lines.slice(start, end).join("\n"), found: true };
}

export function sliceBusinessRequirementSection(markdown: string): {
  content: string;
  found: boolean;
} {
  const body = stripFrontmatter(markdown);
  const brSlice = sliceSectionByRegex(body, BUSINESS_REQ_HEADING_REGEX);
  if (brSlice.found) return brSlice;
  return sliceSectionByRegex(body, FUNCTIONAL_REQ_HEADING_REGEX);
}

function stripLeadingSectionNumber(heading: string): string {
  return heading
    .replace(/^\d+(?:\.\d+)*\.?\s+/, "")
    .replace(/^[a-z]\.\s+/i, "")
    .trim();
}

function normalizeToken(value: string): string {
  return value
    .toLowerCase()
    .replace(/\*\*|`/g, "")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

function normalizeForCompare(value: string): string {
  return value
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/\*\*|`/g, "")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join("\n")
    .toLowerCase();
}

function formatCellDisplay(raw: string): string {
  return raw
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/\\\|/g, "|")
    .replace(/\*\*/g, "")
    .trim();
}

function truncateDisplay(text: string): string {
  if (text.length <= MAX_DISPLAY_CHARS) return text;
  return `${text.slice(0, MAX_DISPLAY_CHARS).trimEnd()}\n… (${text.length - MAX_DISPLAY_CHARS} more chars)`;
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split(/(?<!\\)\|/)
    .map((cell) => formatCellDisplay(cell));
}

function isSeparatorLine(line: string): boolean {
  return /^\|?[\s:-]+\|[\s|:-]+\|?$/.test(line.trim());
}

function detectBucketFromHeading(heading: string): "summary" | "detail" | null {
  const lower = heading.toLowerCase();
  if (lower.includes("summary") || lower.includes("ringkasan")) return "summary";
  if (lower.includes("detail") || lower.includes("spesifikasi")) return "detail";
  return null;
}

function formatBucketCategory(
  bucket: "summary" | "detail" | "table",
  section: string
): string {
  if (bucket === "summary" && !/summary|ringkasan/i.test(section)) {
    return `Summary · ${section}`;
  }
  if (bucket === "detail" && !/detail|spesifikasi/i.test(section)) {
    return `Detail · ${section}`;
  }
  return section;
}

function addUniqueUnit(
  units: ParsedUnit[],
  seenKeys: Map<string, number>,
  baseKey: string,
  category: string,
  field: string,
  rawValue: string
) {
  const trimmed = rawValue.trim();
  if (!trimmed) return;

  const count = (seenKeys.get(baseKey) ?? 0) + 1;
  seenKeys.set(baseKey, count);
  const key = count === 1 ? baseKey : `${baseKey}#${count}`;

  units.push({
    key,
    category: category.slice(0, 120),
    field: field.slice(0, 150),
    displayValue: truncateDisplay(trimmed),
    compareValue: normalizeForCompare(trimmed),
    order: units.length,
  });
}

function parseMarkdownUnits(body: string): ParsedUnit[] {
  const lines = body.split("\n");
  const units: ParsedUnit[] = [];
  const seenKeys = new Map<string, number>();

  let currentSection = "Overview";
  // Sticky bucket stays "summary" or "detail" across sub-headings & group banners!
  let activeBucket: "summary" | "detail" | "table" = "table";
  let proseBuffer: string[] = [];
  let imageCountInSection = 0;

  const flushProse = () => {
    const cleanLines = proseBuffer
      .map((line) => line.replace(/\*\*/g, "").trim())
      .filter(Boolean);
    if (cleanLines.length === 0 && imageCountInSection === 0) {
      proseBuffer = [];
      return;
    }
    const textParts = [...cleanLines];
    if (imageCountInSection > 0) {
      textParts.push(`[${imageCountInSection} mockup UI / gambar]`);
    }
    const sectionKey =
      normalizeToken(stripLeadingSectionNumber(currentSection)) || "overview";
    addUniqueUnit(
      units,
      seenKeys,
      `sec:${sectionKey}`,
      formatBucketCategory(activeBucket, currentSection),
      "Section Content",
      textParts.join("\n")
    );
    proseBuffer = [];
    imageCountInSection = 0;
  };

  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i];
    const trimmed = rawLine.trim();

    if (!trimmed || /^[-*_]{3,}$/.test(trimmed)) {
      i += 1;
      continue;
    }

    const headingMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (headingMatch) {
      flushProse();
      const text = headingMatch[2].replace(/\*\*/g, "").trim();
      const nextBucket = detectBucketFromHeading(text);
      if (nextBucket) {
        activeBucket = nextBucket;
      } else if (BUSINESS_REQ_HEADING_REGEX.test(text)) {
        activeBucket = "table";
      }
      currentSection = text || currentSection;
      i += 1;
      continue;
    }

    if (IMAGE_PLACEHOLDER_REGEX.test(trimmed)) {
      imageCountInSection += 1;
      i += 1;
      continue;
    }

    if (trimmed.startsWith("```")) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length && lines[i].trim().startsWith("```")) {
        i += 1;
      }
      const codeText = codeLines.join("\n").trim();
      if (codeText) {
        proseBuffer.push(lang ? `[${lang}]\n${codeText}` : codeText);
      }
      continue;
    }

    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      isSeparatorLine(lines[i + 1])
    ) {
      flushProse();
      const headers = parseTableRow(trimmed);
      i += 2;
      const sectionKey =
        normalizeToken(stripLeadingSectionNumber(currentSection)) || "table";

      while (i < lines.length && lines[i].trim().includes("|")) {
        const cols = parseTableRow(lines[i]);
        i += 1;
        const primary = (cols[0] ?? "").trim();
        const rest = cols.slice(1).filter(Boolean);
        if (!primary && rest.length === 0) continue;

        if (REQUIREMENT_ID_REGEX.test(primary)) {
          const idKey = primary.toUpperCase().replace(/-/g, "_");
          const labelSuffix =
            cols.length >= 3 && cols[1] && cols[1].length <= 60
              ? ` — ${cols[1]}`
              : "";
          const valueParts: string[] = [];
          for (let c = 1; c < cols.length; c += 1) {
            const val = cols[c]?.trim();
            if (!val) continue;
            const headerName = headers[c]?.trim();
            valueParts.push(
              headerName && cols.length >= 3 ? `${headerName}: ${val}` : val
            );
          }
          addUniqueUnit(
            units,
            seenKeys,
            `req:${activeBucket}:${idKey}`,
            formatBucketCategory(activeBucket, currentSection),
            `${primary}${labelSuffix}`,
            valueParts.join("\n") || primary
          );
        } else {
          const rowLabel = primary || rest[0] || "Row";
          const rowKey = normalizeToken(rowLabel);
          if (!rowKey) continue;
          const rowValue = primary ? rest.join(" | ") : rest.slice(1).join(" | ");
          addUniqueUnit(
            units,
            seenKeys,
            `tbl:${sectionKey}:${rowKey}`,
            formatBucketCategory(activeBucket, currentSection),
            rowLabel,
            rowValue || rowLabel
          );
        }
      }
      continue;
    }

    proseBuffer.push(trimmed);
    i += 1;
  }

  flushProse();
  return units;
}

const STATUS_PRIORITY: Record<DiffStatus, number> = {
  breaking: 0,
  modified: 1,
  added: 2,
  unchanged: 3,
};

export function computeMarkdownDiff(
  sourceMarkdown: string,
  targetMarkdown: string,
  options?: { scope?: DiffScope }
): MarkdownDiffResult {
  const scope: DiffScope = options?.scope ?? "all";

  let sourceBody = stripFrontmatter(sourceMarkdown);
  let targetBody = stripFrontmatter(targetMarkdown);

  if (scope === "business_requirement") {
    const srcSlice = sliceBusinessRequirementSection(sourceMarkdown);
    const tgtSlice = sliceBusinessRequirementSection(targetMarkdown);
    if (srcSlice.found || tgtSlice.found) {
      sourceBody = srcSlice.found ? srcSlice.content : "";
      targetBody = tgtSlice.found ? tgtSlice.content : "";
    }
  }

  let sourceUnits = parseMarkdownUnits(sourceBody);
  let targetUnits = parseMarkdownUnits(targetBody);

  // In Business Requirement scope, focus strictly on structured requirement ID rows
  // (FD_001, RS_001, FR-01, BR-001, etc.) whenever present — eliminating cover/TOC/glossary/mockup noise!
  if (scope === "business_requirement") {
    const srcReq = sourceUnits.filter((u) => u.key.startsWith("req:"));
    const tgtReq = targetUnits.filter((u) => u.key.startsWith("req:"));
    if (srcReq.length > 0 || tgtReq.length > 0) {
      sourceUnits = srcReq;
      targetUnits = tgtReq;
    }
  }

  const sourceMap = new Map(sourceUnits.map((u) => [u.key, u]));
  const targetMap = new Map(targetUnits.map((u) => [u.key, u]));

  const allKeys: string[] = [];
  const addedSet = new Set<string>();
  for (const unit of targetUnits) {
    if (!addedSet.has(unit.key)) {
      allKeys.push(unit.key);
      addedSet.add(unit.key);
    }
  }
  for (const unit of sourceUnits) {
    if (!addedSet.has(unit.key)) {
      allKeys.push(unit.key);
      addedSet.add(unit.key);
    }
  }

  const counts = {
    added: 0,
    modified: 0,
    breaking: 0,
    unchanged: 0,
  };

  const entriesWithOrder: { entry: MarkdownDiffEntry; order: number }[] = [];

  for (const key of allKeys) {
    const src = sourceMap.get(key) ?? null;
    const tgt = targetMap.get(key) ?? null;

    let status: DiffStatus;
    let emptyLabel: string | null = null;

    if (!src && tgt) {
      status = "added";
      emptyLabel = "— (Not present)";
    } else if (src && !tgt) {
      status = "breaking";
      emptyLabel = "— (Removed)";
    } else if (src && tgt && src.compareValue === tgt.compareValue) {
      status = "unchanged";
    } else if (tgt && /\bBREAKING\b/i.test(tgt.displayValue)) {
      status = "breaking";
    } else {
      status = "modified";
    }

    counts[status] += 1;

    entriesWithOrder.push({
      order: tgt?.order ?? src?.order ?? 0,
      entry: {
        key,
        category: tgt?.category ?? src?.category ?? "Business Requirement",
        field: tgt?.field ?? src?.field ?? key,
        sourceValue: src?.displayValue ?? null,
        targetValue: tgt?.displayValue ?? null,
        emptyLabel,
        status,
      },
    });
  }

  entriesWithOrder.sort((a, b) => {
    const pDiff =
      STATUS_PRIORITY[a.entry.status] - STATUS_PRIORITY[b.entry.status];
    if (pDiff !== 0) return pDiff;
    return a.order - b.order;
  });

  return {
    entries: entriesWithOrder.map((item) => item.entry),
    counts,
    scopeApplied: scope,
  };
}
