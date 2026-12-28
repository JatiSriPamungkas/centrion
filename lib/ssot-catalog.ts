import { sliceBusinessRequirementSection } from "@/lib/markdown-diff";
import type { ComputedDiffRow, DiffSummaryCounts } from "@/lib/version-diff";
import type {
  DiffStatus,
  DocumentKind,
  DocumentRevisionMode,
  SsotBucket,
  SsotChangeType,
  SsotRequirementStatus,
} from "@/types/centrion";

export interface CatalogCandidate {
  candidateKey: string;
  bucket: SsotBucket;
  category: string;
  title: string;
  sourceRef: string;
  content: string;
}

export interface MatchableRequirement {
  id: string;
  ssotCode: string;
  bucket: SsotBucket;
  category: string;
  title: string;
  content: string;
}

export interface ReplayDocumentRef {
  id: string;
  revisionMode: DocumentRevisionMode;
  timelineOrder: number;
  versionLabel: string;
}

export interface ReplayRevisionRef {
  requirementId: string;
  documentId: string;
  ssotCode: string;
  bucket: SsotBucket;
  category: string;
  title: string;
  sourceRef: string;
  changeType: SsotChangeType;
  nextContent: string;
}

export interface SnapshotRequirementState {
  requirementId: string;
  ssotCode: string;
  bucket: SsotBucket;
  category: string;
  title: string;
  sourceRef: string;
  content: string;
  status: SsotRequirementStatus;
  order: number;
}

const REQUIREMENT_ID_REGEX = /^[A-Z]{1,6}[_-]?\d{1,5}$/i;
const IMAGE_PLACEHOLDER_REGEX = /^>\s*\*\*\[Gambar\s*\/\s*Mockup UI[^\]]*\]\*\*/i;
const BUSINESS_REQ_HEADING_REGEX =
  /\b(?:business\s+requirements?|kebutuhan\s+bisnis)\b/i;
const TD_PARAM_KEY_REGEX =
  /^(?:SERVICE|END\s*POINT|METHOD|TECHNICAL\s+DESCRIPTION|RELATED\s+TABLE|FIELD\s+INPUT|FIELD\s+OUTPUT|HOST\s+DEV|HOST\s+PROD|HOST\s+UAT|HOST\s+STAGING|UI\s+FLOW\s+HIT\s+API|BODY|RESPONSE|HEADER|HEADERS|QUERY\s*PARAM(?:ETER)?S?)$/i;
const TD_FD_SECTION_REGEX =
  /^(?:[a-z]\.\s*)?((?:FD|RS|CR|BR|OH|OM|RM|ML|MP|DS|MF)[_-]?\d{1,5})\b\s*(.*)$/i;

function normalizeTdParamKey(raw: string): string {
  return raw
    .replace(/\*\*/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .toUpperCase()
    .replace(/^END POINT$/, "ENDPOINT");
}

function isTdParameterTable(headers: string[], rows: string[][]): boolean {
  const normHeaders = headers.map((h) => h.trim().toLowerCase());
  const headerLooksKv =
    normHeaders.some((h) => h === "parameter" || h === "field") &&
    normHeaders.some((h) => h === "value" || h === "keterangan");
  const keyHits = rows.filter((cols) => {
    const paramCell =
      cols.length >= 3 ? cols[1] ?? "" : cols[0] ?? "";
    return TD_PARAM_KEY_REGEX.test(paramCell.replace(/\*\*/g, "").trim());
  }).length;
  return (headerLooksKv && keyHits >= 1) || keyHits >= 2;
}

/**
 * Extracts structured TD candidates modeled around the repeating template:
 *   b. FD_161 New Document
 *     1. General Requirement
 *     2. Frontend
 *     3. Backend -> a. API ... -> Index | Parameter | Value (13 key-value rows)
 *
 * Groups each API parameter table into 1 cohesive `DETAIL` item (`TDR-xxxx`) instead of
 * splitting it into 13 disconnected rows!
 */
function extractTdTemplateCandidates(body: string): CatalogCandidate[] {
  const lines = body.split("\n");
  const candidates: CatalogCandidate[] = [];
  let activeFdSection = "";
  let activeFdRef = "";
  let activeLayer = "";
  let activeApiTitle = "";
  let layerLines: string[] = [];

  const flushLayer = () => {
    const clean = layerLines
      .map((l) => l.replace(/\*\*/g, "").trim())
      .filter((l) => l.length > 0 && !IMAGE_PLACEHOLDER_REGEX.test(l));
    if (clean.length > 0 && activeLayer && /general|frontend/i.test(activeLayer)) {
      const cleanSectionTitle = activeFdSection
        .replace(/^[a-z]\.\s*/i, "")
        .replace(/^(?:FD|RS|CR|BR|OH|OM|RM|ML|MP|DS|MF)[_-]?\d{1,5}\s*/i, "")
        .trim();
      const cat = activeFdSection
        ? `${activeFdSection} · ${activeLayer}`
        : activeLayer;
      candidates.push({
        candidateKey: `td-layer-${candidates.length + 1}`,
        bucket: "GENERAL",
        category: cat.slice(0, 120),
        title: (cleanSectionTitle
          ? `${cleanSectionTitle} — ${activeLayer}`
          : activeLayer
        ).slice(0, 150),
        sourceRef: (activeFdRef || activeLayer).slice(0, 60),
        content: clean.join("\n"),
      });
    }
    layerLines = [];
  };

  let lastApiMeta: {
    candidateIdx: number;
    kvMap: Map<string, string>;
    extraEntries: { key: string; val: string }[];
  } | null = null;

  const formatApiKvContent = (
    kvMap: Map<string, string>,
    extraEntries: { key: string; val: string }[]
  ): string => {
    const orderedKeys = [
      "SERVICE",
      "METHOD",
      "ENDPOINT",
      "HOST DEV",
      "HOST PROD",
      "TECHNICAL DESCRIPTION",
      "RELATED TABLE",
      "UI FLOW HIT API",
      "FIELD INPUT",
      "FIELD OUTPUT",
      "BODY",
      "RESPONSE",
    ];
    const formattedLines: string[] = [];
    const emitted = new Set<string>();
    for (const k of orderedKeys) {
      const v = kvMap.get(k);
      if (v) {
        formattedLines.push(`${k}: ${v}`);
        emitted.add(k);
      }
    }
    for (const entry of extraEntries) {
      if (!emitted.has(entry.key)) {
        formattedLines.push(`${entry.key}: ${entry.val}`);
      }
    }
    return formattedLines.join("\n");
  };

  let i = 0;
  let apiCounter = 0;
  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed || /^[-*_]{3,}$/.test(trimmed)) {
      i += 1;
      continue;
    }

    const hm = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (hm) {
      const text = hm[2].replace(/\*\*/g, "").trim();
      const fdMatch = text.match(TD_FD_SECTION_REGEX);
      if (fdMatch) {
        flushLayer();
        activeFdRef = fdMatch[1].toUpperCase().replace(/-/g, "_");
        activeFdSection = text;
        activeLayer = "";
        activeApiTitle = "";
        lastApiMeta = null;
        i += 1;
        continue;
      }
      if (/^(?:\d+\.\s*)?(?:general\s+requirement|frontend|backend)\b/i.test(text)) {
        flushLayer();
        activeLayer = text.replace(/^\d+\.\s*/, "").trim();
        activeApiTitle = "";
        lastApiMeta = null;
        i += 1;
        continue;
      }
      if (/^[a-z]\.\s+/i.test(text) && /backend/i.test(activeLayer)) {
        activeApiTitle = text.replace(/^[a-z]\.\s+/i, "").trim();
        lastApiMeta = null;
        i += 1;
        continue;
      }
      if (activeLayer && /general|frontend/i.test(activeLayer)) {
        layerLines.push(text);
      }
      i += 1;
      continue;
    }

    // Also catch un-headed "b. FD_161 ...", "1. General Requirement", "2. Frontend", "3. Backend", "a. API ..." lines!
    const rawFdMatch = trimmed.replace(/\*\*/g, "").match(TD_FD_SECTION_REGEX);
    if (rawFdMatch && trimmed.length <= 120) {
      flushLayer();
      activeFdRef = rawFdMatch[1].toUpperCase().replace(/-/g, "_");
      activeFdSection = trimmed.replace(/\*\*/g, "").trim();
      activeLayer = "";
      activeApiTitle = "";
      i += 1;
      continue;
    }
    const rawLayerMatch = trimmed
      .replace(/\*\*/g, "")
      .match(/^\d+\.\s*(General\s+Requirement|Frontend|Backend)\s*$/i);
    if (rawLayerMatch) {
      flushLayer();
      activeLayer = rawLayerMatch[1].trim();
      activeApiTitle = "";
      i += 1;
      continue;
    }
    const rawApiMatch = trimmed
      .replace(/\*\*/g, "")
      .match(/^[a-z]\.\s*(API.*)$/i);
    if (rawApiMatch) {
      activeApiTitle = rawApiMatch[1].trim();
      i += 1;
      continue;
    }

    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      isSeparatorLine(lines[i + 1])
    ) {
      const headers = parseTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes("|")) {
        rows.push(parseTableRow(lines[i]));
        i += 1;
      }

      if (isTdParameterTable(headers, rows)) {
        flushLayer();
        const firstIndexCell =
          rows[0] && rows[0].length >= 3 ? (rows[0][0] ?? "").trim() : "";
        const isContinuationTable =
          firstIndexCell === "" && lastApiMeta !== null && !activeApiTitle;

        const kvEntries: { key: string; val: string }[] = [];
        const kvMap = new Map<string, string>();
        for (const cols of rows) {
          const rawKey = cols.length >= 3 ? cols[1] ?? "" : cols[0] ?? "";
          const rawVal =
            cols.length >= 3
              ? cols.slice(2).join(" | ").trim()
              : cols.slice(1).join(" | ").trim();
          const normKey = normalizeTdParamKey(rawKey);
          if (!normKey || !rawVal) continue;
          kvEntries.push({ key: normKey, val: rawVal });
          kvMap.set(normKey, rawVal);
        }

        if (isContinuationTable && lastApiMeta) {
          for (const [k, v] of kvMap.entries()) {
            lastApiMeta.kvMap.set(k, v);
          }
          lastApiMeta.extraEntries.push(...kvEntries);
          const merged = candidates[lastApiMeta.candidateIdx];
          const method = lastApiMeta.kvMap.get("METHOD")?.toUpperCase() ?? "";
          const endpoint = lastApiMeta.kvMap.get("ENDPOINT") ?? "";
          if (method && endpoint) {
            merged.sourceRef = `${method} ${endpoint}`.slice(0, 60);
          }
          merged.content =
            formatApiKvContent(lastApiMeta.kvMap, lastApiMeta.extraEntries) ||
            merged.title;
          continue;
        }

        apiCounter += 1;
        const method = kvMap.get("METHOD")?.toUpperCase() ?? "";
        const endpoint = kvMap.get("ENDPOINT") ?? "";
        const service = kvMap.get("SERVICE") ?? "";
        const sourceRef =
          method && endpoint
            ? `${method} ${endpoint}`
            : endpoint || activeFdRef || `API-${apiCounter}`;
        const title =
          activeApiTitle ||
          (endpoint && method
            ? `${method} ${endpoint}`
            : service
              ? `${service} API #${apiCounter}`
              : `API Specification #${apiCounter}`);
        const category = activeFdSection
          ? `${activeFdSection} · ${activeLayer || "Backend"}`
          : activeLayer || "Backend";

        const formatted = formatApiKvContent(kvMap, kvEntries);
        candidates.push({
          candidateKey: `td-api-${apiCounter}`,
          bucket: "DETAIL",
          category: category.slice(0, 120),
          title: title.slice(0, 150),
          sourceRef: sourceRef.slice(0, 60),
          content: formatted || title,
        });
        lastApiMeta = {
          candidateIdx: candidates.length - 1,
          kvMap,
          extraEntries: kvEntries,
        };
        activeApiTitle = "";
        continue;
      }
    }

    if (activeLayer && /general|frontend/i.test(activeLayer)) {
      layerLines.push(trimmed);
    }
    i += 1;
  }

  flushLayer();
  return candidates;
}
const STOP_WORDS = new Set([
  "dan",
  "yang",
  "untuk",
  "pada",
  "dari",
  "dengan",
  "atau",
  "the",
  "and",
  "for",
  "with",
  "that",
  "from",
  "into",
  "menu",
  "fitur",
  "data",
  "form",
  "page",
  "view",
  "detail",
  "summary",
  "general",
  "requirement",
  "function",
]);

function stripFrontmatter(markdown: string): string {
  const normalized = markdown.replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) return normalized;
  const endIdx = normalized.indexOf("\n---\n", 4);
  if (endIdx === -1) return normalized;
  return normalized.slice(endIdx + 5).trimStart();
}

function formatCellDisplay(raw: string): string {
  return raw
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/\\\|/g, "|")
    .replace(/\*\*/g, "")
    .trim();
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

function detectBucketFromHeading(heading: string): SsotBucket | null {
  const lower = heading.toLowerCase();
  if (lower.includes("summary") || lower.includes("ringkasan")) return "SUMMARY";
  if (lower.includes("detail") || lower.includes("spesifikasi")) return "DETAIL";
  return null;
}

export function normalizeCompareText(value: string): string {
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

export function formatSsotCode(kind: DocumentKind, sequence: number): string {
  const prefix = kind === "FD" ? "REQ" : "TDR";
  return `${prefix}-${String(sequence).padStart(4, "0")}`;
}

export function extractCatalogCandidates(
  markdown: string,
  kind: DocumentKind
): CatalogCandidate[] {
  if (kind === "TD") {
    const tdCandidates = extractTdTemplateCandidates(stripFrontmatter(markdown));
    if (tdCandidates.length > 0) return tdCandidates;
  }

  const body =
    kind === "FD"
      ? sliceBusinessRequirementSection(markdown).content
      : stripFrontmatter(markdown);

  const lines = body.split("\n");
  const candidates: CatalogCandidate[] = [];
  const fallbackCandidates: CatalogCandidate[] = [];
  let currentSection = kind === "FD" ? "Business Requirement" : "Technical Spec";
  let activeBucket: SsotBucket = "GENERAL";
  let proseBuffer: string[] = [];

  const flushProse = () => {
    const clean = proseBuffer
      .map((line) => line.replace(/\*\*/g, "").trim())
      .filter((line) => line.length > 0 && !IMAGE_PLACEHOLDER_REGEX.test(line));
    if (clean.length > 0) {
      fallbackCandidates.push({
        candidateKey: `sec-${fallbackCandidates.length + 1}`,
        bucket: activeBucket,
        category: currentSection.slice(0, 120),
        title: currentSection.slice(0, 150),
        sourceRef: `SEC-${fallbackCandidates.length + 1}`,
        content: clean.join("\n"),
      });
    }
    proseBuffer = [];
  };

  let i = 0;
  while (i < lines.length) {
    const trimmed = lines[i].trim();
    if (!trimmed || /^[-*_]{3,}$/.test(trimmed)) {
      i += 1;
      continue;
    }

    const hm = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (hm) {
      flushProse();
      const text = hm[2].replace(/\*\*/g, "").trim();
      const nextBucket = detectBucketFromHeading(text);
      if (nextBucket) {
        activeBucket = nextBucket;
      } else if (BUSINESS_REQ_HEADING_REGEX.test(text)) {
        activeBucket = "GENERAL";
      }
      currentSection = text || currentSection;
      i += 1;
      continue;
    }

    if (
      trimmed.includes("|") &&
      i + 1 < lines.length &&
      isSeparatorLine(lines[i + 1])
    ) {
      flushProse();
      const headers = parseTableRow(trimmed);
      const functionColIdx = headers.findIndex(
        (h, idx) => idx >= 1 && /function|fitur|feature|title|nama/i.test(h)
      );
      const menuColIdx = headers.findIndex(
        (h, idx) => idx >= 1 && /menu|modul|module/i.test(h)
      );
      i += 2;

      while (i < lines.length && lines[i].trim().includes("|")) {
        const cols = parseTableRow(lines[i]);
        i += 1;
        const primary = (cols[0] ?? "").trim();
        const rest = cols.slice(1).filter(Boolean);
        if (!primary && rest.length === 0) continue;

        if (REQUIREMENT_ID_REGEX.test(primary)) {
          const sourceRef = primary.toUpperCase().replace(/-/g, "_");
          const preferredTitle =
            (functionColIdx >= 1 ? cols[functionColIdx]?.trim() : "") ||
            (cols.length >= 4 && cols[2]?.trim() ? cols[2].trim() : "") ||
            (cols.length >= 3 && cols[1]?.trim() ? cols[1].trim() : "") ||
            currentSection;
          const menuLabel =
            menuColIdx >= 1 && menuColIdx !== functionColIdx
              ? cols[menuColIdx]?.trim() ?? ""
              : "";
          const categoryText =
            menuLabel &&
            !currentSection.toLowerCase().includes(menuLabel.toLowerCase())
              ? `${currentSection} · ${menuLabel}`
              : currentSection;
          const valueParts: string[] = [];
          for (let c = 1; c < cols.length; c += 1) {
            const val = cols[c]?.trim();
            if (!val) continue;
            const headerName = headers[c]?.trim();
            valueParts.push(
              headerName && cols.length >= 3 ? `${headerName}: ${val}` : val
            );
          }

          candidates.push({
            candidateKey: `cand-${candidates.length + 1}`,
            bucket: activeBucket,
            category: categoryText.slice(0, 120),
            title: preferredTitle.slice(0, 150),
            sourceRef: sourceRef.slice(0, 60),
            content: valueParts.join("\n") || primary,
          });
        } else {
          const rowLabel = (primary || rest[0] || "Item").slice(0, 150);
          const rowValue = primary ? rest.join(" | ") : rest.slice(1).join(" | ");
          fallbackCandidates.push({
            candidateKey: `tbl-${fallbackCandidates.length + 1}`,
            bucket: activeBucket,
            category: currentSection.slice(0, 120),
            title: rowLabel,
            sourceRef: rowLabel.slice(0, 60),
            content: rowValue || rowLabel,
          });
        }
      }
      continue;
    }

    proseBuffer.push(trimmed);
    i += 1;
  }

  flushProse();
  return candidates.length > 0 ? candidates : fallbackCandidates;
}

function tokenizeForSimilarity(text: string): Set<string> {
  const tokens = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .split(/\s+/)
    .filter(
      (t) =>
        t.length >= 2 &&
        !STOP_WORDS.has(t) &&
        !/^(?:fd|rs|cr|br|req|tdr)\d*$/.test(t) &&
        !/^\d+$/.test(t)
    );
  return new Set(tokens);
}

function scoreRequirementMatch(
  candidate: CatalogCandidate,
  req: MatchableRequirement
): number {
  if (req.bucket !== candidate.bucket) return 0;

  const candTitleTokens = tokenizeForSimilarity(candidate.title);
  const reqTitleTokens = tokenizeForSimilarity(req.title);
  if (candTitleTokens.size === 0 || reqTitleTokens.size === 0) return 0;

  let titleHits = 0;
  for (const tok of candTitleTokens) {
    if (reqTitleTokens.has(tok)) titleHits += 1;
  }
  const titleDice =
    (2 * titleHits) / (candTitleTokens.size + reqTitleTokens.size);

  const candTitleNorm = candidate.title.toLowerCase().trim();
  const reqTitleNorm = req.title.toLowerCase().trim();
  const exactTitleBonus =
    candTitleNorm.length >= 4 && candTitleNorm === reqTitleNorm ? 0.25 : 0;

  const candContentTokens = tokenizeForSimilarity(
    candidate.content.slice(0, 240)
  );
  let contentDice = 0;
  if (candContentTokens.size > 0) {
    const reqContentTokens = tokenizeForSimilarity(req.content.slice(0, 240));
    if (reqContentTokens.size > 0) {
      let contentHits = 0;
      for (const tok of candContentTokens) {
        if (reqContentTokens.has(tok)) contentHits += 1;
      }
      contentDice =
        (2 * contentHits) / (candContentTokens.size + reqContentTokens.size);
    }
  }

  return Math.min(1, titleDice * 0.65 + contentDice * 0.35 + exactTitleBonus);
}

/**
 * Pure local similarity hint based on title/content overlap inside the same bucket.
 * Intentionally ignores raw BA IDs (e.g. "FD_001") because BA resets IDs on every PDF!
 */
export function findBestRequirementMatch(
  candidate: CatalogCandidate,
  existing: MatchableRequirement[]
): { match: MatchableRequirement; score: number } | null {
  let bestMatch: MatchableRequirement | null = null;
  let bestScore = 0;

  for (const req of existing) {
    const score = scoreRequirementMatch(candidate, req);
    if (score > bestScore) {
      bestScore = score;
      bestMatch = req;
    }
  }

  if (!bestMatch || bestScore < 0.52) return null;
  return { match: bestMatch, score: Math.round(bestScore * 100) };
}

/**
 * Greedy 1-to-1 match assignment so two candidates in the same document are NEVER
 * suggested to overwrite the exact same existing requirement ID!
 */
export function assignUniqueRequirementMatches(
  candidates: CatalogCandidate[],
  existing: MatchableRequirement[]
): Map<string, { match: MatchableRequirement; score: number }> {
  const scoredPairs: {
    candidateKey: string;
    match: MatchableRequirement;
    score: number;
  }[] = [];

  for (const cand of candidates) {
    for (const req of existing) {
      const score = scoreRequirementMatch(cand, req);
      if (score >= 0.52) {
        scoredPairs.push({
          candidateKey: cand.candidateKey,
          match: req,
          score,
        });
      }
    }
  }

  scoredPairs.sort((a, b) => b.score - a.score);

  const usedCandidates = new Set<string>();
  const usedRequirements = new Set<string>();
  const result = new Map<string, { match: MatchableRequirement; score: number }>();

  for (const pair of scoredPairs) {
    if (
      usedCandidates.has(pair.candidateKey) ||
      usedRequirements.has(pair.match.id)
    ) {
      continue;
    }
    usedCandidates.add(pair.candidateKey);
    usedRequirements.add(pair.match.id);
    result.set(pair.candidateKey, {
      match: pair.match,
      score: Math.round(pair.score * 100),
    });
  }

  return result;
}

/**
 * O(N) event-sourced snapshot replay up to (and including) `upToDocId`.
 * Resets the active map whenever a BASELINE document is encountered!
 */
export function replayCatalogSnapshot(
  orderedDocs: ReplayDocumentRef[],
  revisions: ReplayRevisionRef[],
  upToDocId: string
): Map<string, SnapshotRequirementState> {
  const revisionsByDoc = new Map<string, ReplayRevisionRef[]>();
  for (const rev of revisions) {
    const list = revisionsByDoc.get(rev.documentId) ?? [];
    list.push(rev);
    revisionsByDoc.set(rev.documentId, list);
  }

  const state = new Map<string, SnapshotRequirementState>();
  let orderCounter = 0;

  for (const doc of orderedDocs) {
    const docRevs = revisionsByDoc.get(doc.id) ?? [];
    if (doc.revisionMode === "BASELINE") {
      state.clear();
      orderCounter = 0;
    }

    for (const rev of docRevs) {
      const existing = state.get(rev.requirementId);
      if (rev.changeType === "DEPRECATED") {
        if (existing) {
          state.set(rev.requirementId, {
            ...existing,
            status: "DEPRECATED",
            content: rev.nextContent,
          });
        }
        continue;
      }

      state.set(rev.requirementId, {
        requirementId: rev.requirementId,
        ssotCode: rev.ssotCode,
        bucket: rev.bucket,
        category: rev.category,
        title: rev.title,
        sourceRef: rev.sourceRef,
        content: rev.nextContent,
        status: "ACTIVE",
        order: existing?.order ?? orderCounter++,
      });
    }

    if (doc.id === upToDocId) break;
  }

  return state;
}

const STATUS_PRIORITY: Record<DiffStatus, number> = {
  breaking: 0,
  modified: 1,
  added: 2,
  unchanged: 3,
};

export function diffCatalogSnapshots(
  sourceSnap: Map<string, SnapshotRequirementState>,
  targetSnap: Map<string, SnapshotRequirementState>,
  bucketFilter: "ALL" | SsotBucket = "ALL"
): { items: ComputedDiffRow[]; counts: DiffSummaryCounts } {
  const allIds = new Set<string>([
    ...sourceSnap.keys(),
    ...targetSnap.keys(),
  ]);

  const counts: DiffSummaryCounts = {
    added: 0,
    modified: 0,
    breaking: 0,
    unchanged: 0,
  };

  const rowsWithOrder: { item: ComputedDiffRow; order: number }[] = [];

  for (const reqId of allIds) {
    const src = sourceSnap.get(reqId) ?? null;
    const tgt = targetSnap.get(reqId) ?? null;
    const bucket = tgt?.bucket ?? src?.bucket ?? "GENERAL";

    if (bucketFilter !== "ALL" && bucket !== bucketFilter) continue;

    let status: DiffStatus;
    let emptyLabel: string | undefined;

    if (!src && tgt) {
      status = "added";
      emptyLabel = "— (Not present)";
    } else if (src && !tgt) {
      status = "breaking";
      emptyLabel = "— (Replaced by Baseline)";
    } else if (src && tgt && src.status !== "DEPRECATED" && tgt.status === "DEPRECATED") {
      status = "breaking";
    } else if (
      src &&
      tgt &&
      normalizeCompareText(src.content) === normalizeCompareText(tgt.content) &&
      src.status === tgt.status
    ) {
      status = "unchanged";
    } else {
      status = "modified";
    }

    counts[status] += 1;

    const code = tgt?.ssotCode ?? src?.ssotCode ?? reqId;
    const title = tgt?.title ?? src?.title ?? "";
    const srcRef = src?.sourceRef ? ` [${src.sourceRef}]` : "";
    const tgtRef = tgt?.sourceRef ? ` [${tgt.sourceRef}]` : "";
    const bucketLabel =
      bucket === "SUMMARY"
        ? "Summary"
        : bucket === "DETAIL"
          ? "Detail"
          : "General";
    const categoryText = tgt?.category ?? src?.category ?? "SSOT";

    rowsWithOrder.push({
      order: tgt?.order ?? src?.order ?? 0,
      item: {
        row: {
          id: reqId,
          category: `${bucketLabel} · ${categoryText}`,
          field: title ? `${code} — ${title}` : code,
          emptyLabel,
          values: {
            source: src ? `${src.content}${srcRef}` : null,
            target: tgt
              ? tgt.status === "DEPRECATED"
                ? `[DEPRECATED] ${tgt.content}${tgtRef}`
                : `${tgt.content}${tgtRef}`
              : null,
          },
        },
        sourceValue: src ? `${src.content}${srcRef}` : null,
        targetValue: tgt
          ? tgt.status === "DEPRECATED"
            ? `[DEPRECATED] ${tgt.content}${tgtRef}`
            : `${tgt.content}${tgtRef}`
          : null,
        status,
      },
    });
  }

  rowsWithOrder.sort((a, b) => {
    const pDiff = STATUS_PRIORITY[a.item.status] - STATUS_PRIORITY[b.item.status];
    if (pDiff !== 0) return pDiff;
    return a.order - b.order;
  });

  return {
    items: rowsWithOrder.map((entry) => entry.item),
    counts,
  };
}

export function buildMasterSsotMarkdown(
  projectCode: string,
  kind: DocumentKind,
  requirements: {
    ssotCode: string;
    bucket: SsotBucket;
    category: string;
    title: string;
    content: string;
    status: SsotRequirementStatus;
    lastSourceRef: string;
    lastVersionLabel: string | null;
  }[]
): string {
  const dateStr = new Date().toISOString().slice(0, 10);
  const activeCount = requirements.filter((r) => r.status === "ACTIVE").length;
  const lines: string[] = [
    "---",
    `title: "${projectCode} Master Living SSOT (${kind})"`,
    `doc_type: ${kind}`,
    `project: "${projectCode}"`,
    `active_requirements: ${activeCount}`,
    `total_requirements: ${requirements.length}`,
    `generated_at: "${dateStr}"`,
    `source: "Centrion Living SSOT Catalog"`,
    "---",
    "",
    `# ${projectCode} — Master Living SSOT (${kind})`,
    "",
  ];

  const bucketGroups: { bucket: SsotBucket; heading: string }[] = [
    { bucket: "SUMMARY", heading: "## Summary Functional Requirements" },
    { bucket: "DETAIL", heading: "## Detail Functional Requirements" },
    { bucket: "GENERAL", heading: "## General Specifications" },
  ];

  for (const group of bucketGroups) {
    const items = requirements.filter((r) => r.bucket === group.bucket);
    if (items.length === 0) continue;

    lines.push(group.heading, "");
    lines.push("| SSOT ID | Source Ref | Category | Title | Content | Status |");
    lines.push("| --- | --- | --- | --- | --- | --- |");

    for (const item of items) {
      const safe = (v: string) =>
        v.replace(/\r?\n/g, "<br>").replace(/\|/g, "\\|").trim();
      const sourceText = item.lastVersionLabel
        ? `${item.lastSourceRef} (${item.lastVersionLabel})`
        : item.lastSourceRef;
      lines.push(
        `| ${safe(item.ssotCode)} | ${safe(sourceText)} | ${safe(item.category)} | ${safe(item.title)} | ${safe(item.content)} | ${item.status} |`
      );
    }
    lines.push("");
  }

  return lines.join("\n").trimEnd() + "\n";
}
