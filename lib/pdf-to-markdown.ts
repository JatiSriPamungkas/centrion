export interface PdfConversionStats {
  pageCount: number;
  wordCount: number;
  charCount: number;
  headingCount: number;
  tableCount: number;
  codeBlockCount: number;
  listItemCount: number;
  strippedHeaderFooterLines: number;
  strippedWatermarkSpans: number;
  strippedTocLines: number;
  mergedTableLines: number;
  durationMs: number;
  isLikelyScanned: boolean;
}

export interface PdfConversionMetadata {
  pdfTitle?: string;
  pdfAuthor?: string;
  pdfSubject?: string;
  pdfCreator?: string;
}

export interface PdfConversionResult {
  sourcePdf: string;
  filename: string;
  title: string;
  markdown: string;
  stats: PdfConversionStats;
  warnings: string[];
  metadata: PdfConversionMetadata;
}

export interface ConvertPdfOptions {
  sourceFilename: string;
  docType?: "FD" | "TD";
  versionLabel?: string;
  includeFrontmatter?: boolean;
  startPage?: number;
  maxPages?: number;
}

interface TextSpan {
  str: string;
  x: number;
  y: number;
  width: number;
  fontSize: number;
  fontName: string;
  isBold: boolean;
  isItalic: boolean;
  isMono: boolean;
}

interface LineCell {
  text: string;
  richText: string;
  xStart: number;
  xEnd: number;
  fontSize: number;
  isBold: boolean;
  isMono: boolean;
  startsWithBoldLabel: boolean;
}

interface VectorBulletPoint {
  centerX: number;
  centerY: number;
  rightX: number;
}

interface ImagePlaceholderPoint {
  x: number;
  y: number;
  width: number;
  height: number;
  pageNum: number;
}

interface StructuredLine {
  pageNum: number;
  pageWidth: number;
  pageHeight: number;
  y: number;
  xStart: number;
  xEnd: number;
  fontSize: number;
  isBold: boolean;
  isMono: boolean;
  startsWithBoldLabel: boolean;
  hasVectorBullet: boolean;
  imageMeta?: { width: number; height: number; pageNum: number };
  text: string;
  richText: string;
  cells: LineCell[];
  spans: TextSpan[];
}

interface PdfTextItemLike {
  str?: string;
  transform?: number[];
  width?: number;
  height?: number;
  fontName?: string;
  hasEOL?: boolean;
}

interface PdfStyleLike {
  fontFamily?: string;
}

type DocBlock =
  | { kind: "heading"; level: 1 | 2 | 3 | 4; text: string }
  | { kind: "table"; headerKey: string; headerRow: string[]; bodyRows: string[][] }
  | { kind: "code"; lang: string; code: string }
  | { kind: "ul"; items: string[] }
  | { kind: "ol"; startNum: number; items: string[] }
  | { kind: "image"; pageNum: number; width: number; height: number }
  | { kind: "paragraph"; text: string }
  | { kind: "pageBreak" };

const PDF_MAGIC = Buffer.from("%PDF-");

const BULLET_REGEX =
  /^(?:[•●◦▪■▸►‣∙]|[\uF0A0-\uF0FF\u25A0-\u25FF\u2022-\u2027])\s*(.+)$|^(?:[-–—*]\s+)(.+)$/;
const SUB_BULLET_REGEX = /^(?:[→➔➜↳]|->|=>)\s*(.+)$/;
const DECORATIVE_CIRCLE_REGEX = /^[○◯◦]$/;
const LETTER_SUBHEADING_REGEX = /^[a-z]\.\s+[A-Z]/;
const MULTI_NUM_HEADING_REGEX = /^(\d{1,2}\.\d{1,2}(?:\.\d{1,2})?)\.?\s+\S/;
const ALL_CAPS_BANNER_REGEX = /^[A-Z][A-Z0-9 &/\-()]{3,52}$/;
const REQUIREMENT_ID_REGEX = /^[A-Z]{1,6}[_-]?\d{1,5}$/i;
const TD_PARAM_KEY_REGEX =
  /^(?:SERVICE|END\s*POINT|METHOD|TECHNICAL\s+DESCRIPTION|RELATED\s+TABLE|FIELD\s+INPUT|FIELD\s+OUTPUT|HOST\s+DEV|HOST\s+PROD|HOST\s+UAT|HOST\s+STAGING|UI\s+FLOW\s+HIT\s+API|BODY|RESPONSE|HEADER|HEADERS|QUERY\s*PARAM(?:ETER)?S?)$/i;

function isTdKeyValueHeader(header: string[] | null): boolean {
  if (!header || header.length < 2 || header.length > 3) return false;
  const normalized = header.map((h) => h.replace(/\*\*/g, "").trim().toLowerCase());
  const hasParam = normalized.some((h) => h === "parameter" || h === "field");
  const hasValue = normalized.some((h) => h === "value" || h === "keterangan");
  return hasParam && hasValue;
}

function stripMdBold(value: string): string {
  return value.replace(/\*\*/g, "").trim();
}
const ORDERED_REGEX = /^(\d{1,3})[.)]\s+(.+)$/;
const SECTION_NUMBER_REGEX = /^(\d{1,2}(?:\.\d{1,2}){0,3})[.)]?\s+\S/;
const INLINE_LABEL_REGEX =
  /^(?:note|notes|catatan|keterangan|example|contoh|status|input|output|url|method|endpoint|header|headers|parameter|parameters|params|request|response|author|penulis|reviewer|tanggal|date|versi|version|dokumen|document|lampiran|referensi|reference)\s*:\s*(.*)$/i;
const TOC_HEADING_REGEX = /^(?:daftar\s+isi|table\s+of\s+contents|contents)$/i;
const TOC_DOTTED_LINE_REGEX =
  /^.{2,120}(?:\.\s*){3,}\d{1,4}$|^.{2,120}[…_]{2,}\s*\d{1,4}$/;
const PAGE_NUMBER_NOISE_REGEX =
  /^(?:page|halaman|hal\.?)?\s*\d{1,4}(?:\s*(?:of|dari|\/)\s*\d{1,4})?$|^[-–—]\s*\d{1,4}\s*[-–—]$/i;
const CONFIDENTIAL_NOISE_REGEX =
  /^(?:strictly\s+)?confidential$|^internal\s+use\s+only$|^dokumen\s+(?:ini\s+bersifat\s+)?rahasia$|^proprietary\s+(?:and|&)\s+confidential$|^©\s*\d{4}.*$/i;
const RULE_DIVIDER_REGEX = /^[\s_\-=~.·•]{5,}$/;

const BOLD_FONT_REGEX = /bold|black|heavy|semibold|demi|medi(?:um)?|\bbd\b/i;
const ITALIC_FONT_REGEX = /italic|oblique/i;
const MONO_FONT_REGEX =
  /courier|mono|consolas|menlo|fira\s?code|source\s?code|dejavusansmono|lucidaconsole|inconsolata|roboto\s?mono|jetbrains/i;
const HTTP_LINE_REGEX =
  /^(?:GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s+\/\S+(?:\s+HTTP\/[\d.]+)?$/;

export function hasPdfMagicHeader(buffer: Uint8Array): boolean {
  const head = Buffer.from(buffer.subarray(0, Math.min(1024, buffer.length)));
  return head.indexOf(PDF_MAGIC) !== -1;
}

function cleanPdfText(input: string): string {
  return input
    .replace(/\uFB00/g, "ff")
    .replace(/\uFB01/g, "fi")
    .replace(/\uFB02/g, "fl")
    .replace(/\uFB03/g, "ffi")
    .replace(/\uFB04/g, "ffl")
    .replace(/\uFB05/g, "st")
    .replace(/\uFB06/g, "st")
    .replace(/[\u00A0\u2007\u202F]/g, " ")
    .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, "")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2026/g, "...")
    .replace(/\s+/g, " ");
}

function tidyInlinePunctuation(text: string): string {
  return text
    // Remove stray space before closing punctuation ONLY at end-of-token (never glue "atau ./toggle.sh"!)
    .replace(/\s+([,.;:!?)\]])(?=$|\s|["')\]`*])/g, "$1")
    // Remove stray space after opening parens/brackets: "( `mpris`" -> "(`mpris`"
    .replace(/([(\[])\s+/g, "$1")
    // Join Rust attribute wrap "# [tauri::command]" -> "#[tauri::command]"
    .replace(/#\s+(`?\[[A-Za-z_][\w:]*\]`?)/g, "#$1")
    // Clean comma-attached code span like "`Ctrl + Alt + K` ," -> "`Ctrl + Alt + K`,"
    .replace(/`([,.;:!?)])/g, "`$1")
    // Collapse repeated spaces
    .replace(/\s{2,}/g, " ")
    .trim();
}

function normalizeForRepeatCheck(text: string): string {
  return text.trim().replace(/\d+/g, "#").replace(/\s+/g, " ").toLowerCase();
}

function sanitizeBaseName(filename: string): string {
  const base = filename
    .replace(/\\/g, "/")
    .split("/")
    .pop()
    ?.replace(/\.pdf$/i, "")
    .trim();
  return (base || "document").replace(/[^\w.\- ]+/g, "_");
}

function escapeMarkdownCell(text: string): string {
  return tidyInlinePunctuation(text)
    .replace(/\|/g, "\\|")
    .replace(/\r?\n/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function yamlQuote(value: string): string {
  return JSON.stringify(value.replace(/\s+/g, " ").trim());
}

function extractBulletText(text: string): string | null {
  const match = text.match(BULLET_REGEX);
  if (!match) return null;
  const content = (match[1] ?? match[2] ?? "").trim();
  // Avoid treating standalone hollow bullet "○" as a list item
  if (!content || DECORATIVE_CIRCLE_REGEX.test(content)) return null;
  return content;
}

function extractSubBulletText(text: string): string | null {
  const match = text.match(SUB_BULLET_REGEX);
  if (!match) return null;
  const content = match[1].trim();
  return content.length > 0 ? content : null;
}

function isPlaceholderImageLine(line: StructuredLine): boolean {
  return Boolean(line.imageMeta);
}

function isRotatedWatermark(transform: number[]): boolean {
  const a = transform[0] ?? 1;
  const b = transform[1] ?? 0;
  const c = transform[2] ?? 0;
  const d = transform[3] ?? 1;
  const scale = Math.max(Math.abs(a), Math.abs(d), 0.001);
  return Math.abs(b) > scale * 0.15 || Math.abs(c) > scale * 0.15;
}

function buildCellRichText(spans: TextSpan[]): {
  plain: string;
  rich: string;
  startsWithBoldLabel: boolean;
} {
  let plain = "";
  let rich = "";
  let inMono = false;
  let inBold = false;
  let hasMixedStyles = false;

  const totalNonWs = spans.reduce(
    (sum, s) => sum + s.str.replace(/\s+/g, "").length,
    0
  );
  const allBold =
    totalNonWs > 0 &&
    spans.reduce(
      (sum, s) => sum + (s.isBold ? s.str.replace(/\s+/g, "").length : 0),
      0
    ) /
      totalNonWs >=
      0.85;
  const rawJoined = spans.map((s) => s.str).join("").trim();
  const isTrailingMonoFragment =
    rawJoined.length <= 45 && /[.,;:!?]$/.test(rawJoined);
  const allMono =
    !isTrailingMonoFragment &&
    totalNonWs > 0 &&
    spans.reduce(
      (sum, s) => sum + (s.isMono ? s.str.replace(/\s+/g, "").length : 0),
      0
    ) /
      totalNonWs >=
      0.85;

  const closeMono = () => {
    if (inMono) {
      // Avoid leaving trailing spaces inside backticks
      const match = rich.match(/(\s+)$/);
      if (match) {
        rich = `${rich.slice(0, -match[1].length)}\`${match[1]}`;
      } else {
        rich += "`";
      }
      inMono = false;
    }
  };

  const closeBold = () => {
    if (inBold) {
      const match = rich.match(/(\s+)$/);
      if (match) {
        rich = `${rich.slice(0, -match[1].length)}**${match[1]}`;
      } else {
        rich += "**";
      }
      inBold = false;
    }
  };

  for (let idx = 0; idx < spans.length; idx += 1) {
    const sp = spans[idx];
    const cleanStr = cleanPdfText(sp.str);
    if (!cleanStr) continue;

    let needSpace = false;
    if (idx > 0) {
      const prev = spans[idx - 1];
      const gap = sp.x - (prev.x + prev.width);
      const spaceThreshold = Math.max(
        1.1,
        Math.min(prev.fontSize, sp.fontSize) * 0.15
      );
      needSpace =
        gap > spaceThreshold &&
        !plain.endsWith(" ") &&
        !cleanStr.startsWith(" ");
    }

    const useMonoTag = !allMono && sp.isMono && cleanStr.trim().length > 0;
    const useBoldTag = !allBold && !sp.isMono && sp.isBold && cleanStr.trim().length > 0;
    if (useMonoTag || useBoldTag) hasMixedStyles = true;

    const isPurePunct = /^[,.;:!?)(\]]+$/.test(cleanStr.trim());

    if (useMonoTag) {
      closeBold();
      if (needSpace) {
        plain += " ";
        rich += inMono ? " " : " ";
      }
      if (!inMono) {
        rich += "`";
        inMono = true;
      }
      plain += cleanStr;
      rich += cleanStr;
    } else if (useBoldTag && !isPurePunct) {
      closeMono();
      if (needSpace) {
        plain += " ";
        rich += " ";
      }
      if (!inBold) {
        rich += "**";
        inBold = true;
      }
      plain += cleanStr;
      rich += cleanStr;
    } else {
      // Keep closing colon attached cleanly to bold label ("**Label:**")
      if (inBold && cleanStr.trim() === ":") {
        plain += ":";
        rich += ":";
        continue;
      }
      if (cleanStr.trim().length > 0) {
        closeMono();
        closeBold();
      }
      if (needSpace) {
        plain += " ";
        rich += " ";
      }
      plain += cleanStr;
      rich += cleanStr;
    }
  }

  closeMono();
  closeBold();

  const plainTrimmed = tidyInlinePunctuation(plain.replace(/\s+/g, " ").trim());
  const richTrimmed = hasMixedStyles
    ? tidyInlinePunctuation(
        rich
          .replace(/\s+/g, " ")
          // Unwrap trivial empty markers
          .replace(/\*\*\s*\*\*/g, "")
          .replace(/`\s*`/g, "")
          .trim()
      )
    : plainTrimmed;

  // Detect leading bold label like "**Skema Kontrak IPC:** ..." or "**Mekanisme Internal** `./toggle.sh`: ..."
  const boldColonMatch = richTrimmed.match(/^\*\*([^*]{2,75}?):\*\*/);
  const boldWithCodeColonMatch = /^\*\*[^*]{2,60}\*\*\s+`[^`]{1,40}`\s*:/.test(
    richTrimmed
  );
  const plainColonInsideBold =
    !allBold &&
    richTrimmed.startsWith("**") &&
    Boolean(
      boldColonMatch ||
        boldWithCodeColonMatch ||
        /^\*\*[^*]{2,60}\*\*\s*:/.test(richTrimmed)
    );

  return {
    plain: plainTrimmed,
    rich: richTrimmed,
    startsWithBoldLabel: plainColonInsideBold,
  };
}

function multiplyMatrix(m1: number[], m2: number[]): number[] {
  return [
    m1[0] * m2[0] + m1[2] * m2[1],
    m1[1] * m2[0] + m1[3] * m2[1],
    m1[0] * m2[2] + m1[2] * m2[3],
    m1[1] * m2[2] + m1[3] * m2[3],
    m1[0] * m2[4] + m1[2] * m2[5] + m1[4],
    m1[1] * m2[4] + m1[3] * m2[5] + m1[5],
  ];
}

function applyMatrix(m: number[], x: number, y: number): [number, number] {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

function isAllCapsBanner(text: string): boolean {
  const t = text.trim();
  if (!ALL_CAPS_BANNER_REGEX.test(t)) return false;
  if (t.split(/\s+/).length > 6) return false;
  // Require at least 2 uppercase letters and avoid single status words like "MEDIUM"/"HIGH"
  const letters = t.replace(/[^A-Z]/g, "").length;
  return letters >= 5 && t.includes(" ");
}

function extractPageGraphics(
  opList: { fnArray: number[]; argsArray: unknown[] },
  ops: Record<string, number>,
  pageNum: number
): {
  vectorBullets: VectorBulletPoint[];
  largeImages: ImagePlaceholderPoint[];
  vRuleXs: number[];
} {
  const fillOps = new Set<number>([
    ops.fill,
    ops.eoFill,
    ops.fillStroke,
    ops.eoFillStroke,
    ops.closeFillStroke,
    ops.closeEOFillStroke,
  ]);
  const strokeOps = new Set<number>([
    ops.stroke,
    ops.closeStroke,
    ops.fillStroke,
    ops.closeFillStroke,
  ]);
  const imageOps = new Set<number>([
    ops.paintImageXObject,
    ops.paintInlineImageXObject,
    ops.paintImageMaskXObject,
  ]);
  const ctmStack: number[][] = [];
  let ctm = [1, 0, 0, 1, 0, 0];
  const vectorBullets: VectorBulletPoint[] = [];
  const largeImages: ImagePlaceholderPoint[] = [];
  const vRuleBuckets = new Map<number, number>();

  for (let i = 0; i < opList.fnArray.length; i += 1) {
    const fn = opList.fnArray[i];
    const args = opList.argsArray[i];

    if (fn === ops.save) {
      ctmStack.push([...ctm]);
      continue;
    }
    if (fn === ops.restore) {
      const prev = ctmStack.pop();
      if (prev) ctm = prev;
      continue;
    }
    if (fn === ops.paintFormXObjectBegin) {
      ctmStack.push([...ctm]);
      if (Array.isArray(args) && Array.isArray(args[0]) && args[0].length >= 6) {
        ctm = multiplyMatrix(ctm, args[0] as number[]);
      }
      continue;
    }
    if (fn === ops.paintFormXObjectEnd) {
      const prev = ctmStack.pop();
      if (prev) ctm = prev;
      continue;
    }
    if (fn === ops.transform && Array.isArray(args) && args.length >= 6) {
      ctm = multiplyMatrix(ctm, args as number[]);
      continue;
    }
    if (imageOps.has(fn)) {
      const [x1, y1] = applyMatrix(ctm, 0, 0);
      const [x2, y2] = applyMatrix(ctm, 1, 1);
      const width = Math.round(Math.abs(x2 - x1));
      const height = Math.round(Math.abs(y2 - y1));
      // Ignore tiny logos/icons (e.g. 31x38 header logo); capture mockups, diagrams, and wide banners (e.g. 503x21)
      const isContentImage =
        (width >= 60 && height >= 40) ||
        (width >= 150 && height >= 16) ||
        width * height >= 3600;
      if (isContentImage) {
        largeImages.push({
          x: Math.round(Math.min(x1, x2)),
          y: Math.round(Math.max(y1, y2)),
          width,
          height,
          pageNum,
        });
      }
      continue;
    }
    if (fn === ops.constructPath && Array.isArray(args) && args.length >= 3) {
      const paintOp = args[0] as number;
      const bbox = args[2] as ArrayLike<number> | null;
      if (!bbox || bbox.length < 4) continue;

      const [x1, y1] = applyMatrix(ctm, bbox[0], bbox[1]);
      const [x2, y2] = applyMatrix(ctm, bbox[2], bbox[3]);
      const minX = Math.min(x1, x2);
      const maxX = Math.max(x1, x2);
      const minY = Math.min(y1, y2);
      const maxY = Math.max(y1, y2);
      const width = maxX - minX;
      const height = maxY - minY;

      // Track vertical table border lines (stroked OR filled) to split tight table columns accurately!
      if ((strokeOps.has(paintOp) || fillOps.has(paintOp)) && height >= 12 && width <= 2.5) {
        const roundedX = Math.round((minX + maxX) / 2);
        vRuleBuckets.set(roundedX, (vRuleBuckets.get(roundedX) ?? 0) + 1);
      }

      if (!fillOps.has(paintOp)) continue;
      if (width < 1.5 || width > 7.5 || height < 1.5 || height > 7.5) continue;
      const aspect = Math.max(width, height) / Math.max(0.1, Math.min(width, height));
      if (aspect > 1.8) continue;

      vectorBullets.push({
        centerX: (minX + maxX) / 2,
        centerY: (minY + maxY) / 2,
        rightX: maxX,
      });
    }
  }

  // Deduplicate nearby vertical rule X positions (merge within 3pt), keeping real repeating borders
  const rawXs = Array.from(vRuleBuckets.entries())
    .filter(([, count]) => count >= 2)
    .map(([x]) => x)
    .sort((a, b) => a - b);
  const vRuleXs: number[] = [];
  for (const x of rawXs) {
    if (vRuleXs.length === 0 || x - vRuleXs[vRuleXs.length - 1] > 4) {
      vRuleXs.push(x);
    }
  }

  return { vectorBullets, largeImages, vRuleXs };
}

function attachVectorBullets(
  lines: StructuredLine[],
  vectorBullets: VectorBulletPoint[]
): void {
  if (vectorBullets.length === 0) return;

  for (const line of lines) {
    if (line.cells.length === 0) continue;
    const matched = vectorBullets.some((dot) => {
      const horizGap = line.xStart - dot.rightX;
      const alignedY =
        dot.centerY >= line.y - 2 &&
        dot.centerY <= line.y + line.fontSize * 0.95;
      return horizGap >= 1 && horizGap <= 28 && alignedY;
    });
    if (matched) {
      line.hasVectorBullet = true;
    }
  }
}

function groupSpansIntoLines(
  spans: TextSpan[],
  pageNum: number,
  pageWidth: number,
  pageHeight: number
): StructuredLine[] {
  const usable = spans.filter((s) => s.str.length > 0);
  if (usable.length === 0) return [];

  const sorted = [...usable].sort((a, b) => {
    if (Math.abs(a.y - b.y) > 2.2) return b.y - a.y;
    return a.x - b.x;
  });

  const rawGroups: {
    ySum: number;
    count: number;
    fontSizeRef: number;
    spans: TextSpan[];
  }[] = [];

  for (const span of sorted) {
    if (span.str.trim().length === 0) continue;

    let bestGroup: (typeof rawGroups)[number] | null = null;
    let bestDist = Number.POSITIVE_INFINITY;

    for (const group of rawGroups) {
      const avgY = group.ySum / group.count;
      const tolerance = Math.max(
        2.8,
        Math.min(group.fontSizeRef, span.fontSize) * 0.42
      );
      const dist = Math.abs(span.y - avgY);
      if (dist <= tolerance && dist < bestDist) {
        bestDist = dist;
        bestGroup = group;
      }
    }

    if (bestGroup) {
      bestGroup.spans.push(span);
      bestGroup.ySum += span.y;
      bestGroup.count += 1;
    } else {
      rawGroups.push({
        ySum: span.y,
        count: 1,
        fontSizeRef: span.fontSize,
        spans: [span],
      });
    }
  }

  const lines: StructuredLine[] = rawGroups
    .map((group) => {
      const ordered = [...group.spans].sort((a, b) => a.x - b.x);
      const totalWeight = ordered.reduce(
        (sum, s) => sum + Math.max(1, s.str.trim().length),
        0
      );
      const avgFontSize =
        ordered.reduce(
          (sum, s) => sum + s.fontSize * Math.max(1, s.str.trim().length),
          0
        ) / Math.max(1, totalWeight);

      const columnGapThreshold = Math.max(9.5, avgFontSize * 1.05);

      const cells: LineCell[] = [];
      let currentSpans: TextSpan[] = [];

      const flushCell = () => {
        if (currentSpans.length === 0) return;
        let totalChars = 0;
        let boldChars = 0;
        let monoChars = 0;
        let weightedSize = 0;

        for (const sp of currentSpans) {
          const nonWs = sp.str.replace(/\s+/g, "").length;
          totalChars += nonWs;
          weightedSize += sp.fontSize * Math.max(1, nonWs);
          if (sp.isBold) boldChars += nonWs;
          if (sp.isMono) monoChars += nonWs;
        }

        const { plain, rich, startsWithBoldLabel } =
          buildCellRichText(currentSpans);
        if (!plain) {
          currentSpans = [];
          return;
        }

        const first = currentSpans[0];
        const last = currentSpans[currentSpans.length - 1];
        cells.push({
          text: plain,
          richText: rich,
          xStart: first.x,
          xEnd: last.x + last.width,
          fontSize: weightedSize / Math.max(1, totalChars),
          isBold: totalChars > 0 && boldChars / totalChars >= 0.7,
          isMono: totalChars > 0 && monoChars / totalChars >= 0.7,
          startsWithBoldLabel,
        });
        currentSpans = [];
      };

      for (let i = 0; i < ordered.length; i += 1) {
        const sp = ordered[i];
        if (currentSpans.length > 0) {
          const prev = currentSpans[currentSpans.length - 1];
          const gap = sp.x - (prev.x + prev.width);
          const prevText = currentSpans.map((c) => c.str).join("").trim();
          const isListLead =
            prevText.length <= 7 &&
            gap <= avgFontSize * 3.5 &&
            (Boolean(extractBulletText(`${prevText} x`)) ||
              /^\d{1,3}(?:\.\d{1,2}){0,3}[.)]$/.test(prevText));

          if (!isListLead && gap > columnGapThreshold) {
            flushCell();
          }
        }
        currentSpans.push(sp);
      }
      flushCell();

      if (cells.length === 0) return null;

      const joinedPlain = tidyInlinePunctuation(
        cells.map((c) => c.text).join(" ")
      );
      const joinedRich = tidyInlinePunctuation(
        cells.map((c) => c.richText).join(" ")
      );
      if (!joinedPlain || RULE_DIVIDER_REGEX.test(joinedPlain)) {
        return null;
      }

      const nonWsTotal = cells.reduce(
        (sum, c) => sum + c.text.replace(/\s+/g, "").length,
        0
      );
      const boldTotal = cells.reduce(
        (sum, c) => sum + (c.isBold ? c.text.replace(/\s+/g, "").length : 0),
        0
      );
      const monoTotal = cells.reduce(
        (sum, c) => sum + (c.isMono ? c.text.replace(/\s+/g, "").length : 0),
        0
      );

      return {
        pageNum,
        pageWidth,
        pageHeight,
        y: group.ySum / group.count,
        xStart: cells[0].xStart,
        xEnd: cells[cells.length - 1].xEnd,
        fontSize: avgFontSize,
        isBold: nonWsTotal > 0 && boldTotal / nonWsTotal >= 0.7,
        isMono: nonWsTotal > 0 && monoTotal / nonWsTotal >= 0.7,
        startsWithBoldLabel: cells[0].startsWithBoldLabel,
        hasVectorBullet: false,
        text: joinedPlain,
        richText: joinedRich,
        cells,
        spans: ordered,
      };
    })
    .filter((line): line is StructuredLine => line !== null);

  return lines.sort((a, b) => b.y - a.y);
}

function stripNoiseAndHeaders(
  pagesLines: StructuredLine[][],
  pageCount: number
): {
  cleanedPages: StructuredLine[][];
  strippedHeaderFooterLines: number;
  strippedTocLines: number;
} {
  let strippedHeaderFooterLines = 0;
  let strippedTocLines = 0;
  const patternPages = new Map<string, Set<number>>();

  if (pageCount >= 3) {
    for (const lines of pagesLines) {
      for (const line of lines) {
        if (isPlaceholderImageLine(line)) continue;
        // Expanded top band (0.85) catches multi-row Google Docs / Word headers (e.g. y=739/842)
        const inBand =
          line.y > line.pageHeight * 0.85 || line.y < line.pageHeight * 0.11;
        if (!inBand) continue;
        const norm = normalizeForRepeatCheck(line.text);
        if (!norm) continue;
        const set = patternPages.get(norm) ?? new Set<number>();
        set.add(line.pageNum);
        patternPages.set(norm, set);
      }
    }
  }

  const repeatThreshold = Math.max(2, Math.ceil(pageCount * 0.55));
  const repeatedPatterns = new Set<string>();
  for (const [pattern, pages] of patternPages.entries()) {
    if (pages.size >= repeatThreshold) {
      repeatedPatterns.add(pattern);
    }
  }

  const cleanedPages = pagesLines.map((lines) => {
    const noHeaders = lines.filter((line) => {
      if (isPlaceholderImageLine(line)) return true;
      const trimmed = line.text.trim();
      if (DECORATIVE_CIRCLE_REGEX.test(trimmed)) {
        return false;
      }

      const inBand =
        line.y > line.pageHeight * 0.85 || line.y < line.pageHeight * 0.11;

      if (CONFIDENTIAL_NOISE_REGEX.test(trimmed)) {
        strippedHeaderFooterLines += 1;
        return false;
      }

      if (inBand) {
        if (PAGE_NUMBER_NOISE_REGEX.test(trimmed)) {
          strippedHeaderFooterLines += 1;
          return false;
        }
        if (pageCount >= 3) {
          const norm = normalizeForRepeatCheck(trimmed);
          if (repeatedPatterns.has(norm)) {
            strippedHeaderFooterLines += 1;
            return false;
          }
        }
      }
      return true;
    });

    const filteredToc: StructuredLine[] = [];
    for (let i = 0; i < noHeaders.length; i += 1) {
      const line = noHeaders[i];
      if (TOC_DOTTED_LINE_REGEX.test(line.text.trim())) {
        strippedTocLines += 1;
        continue;
      }
      if (TOC_HEADING_REGEX.test(line.text.trim())) {
        const upcoming = noHeaders.slice(i + 1, i + 5);
        const hasDottedSoon = upcoming.some((u) =>
          TOC_DOTTED_LINE_REGEX.test(u.text.trim())
        );
        if (hasDottedSoon) {
          strippedTocLines += 1;
          continue;
        }
      }
      filteredToc.push(line);
    }

    return filteredToc;
  });

  return { cleanedPages, strippedHeaderFooterLines, strippedTocLines };
}

function detectBodyFontSize(lines: StructuredLine[]): number {
  const weights = new Map<number, number>();
  for (const line of lines) {
    const bucket = Math.round(line.fontSize * 2) / 2;
    const weight = line.text.replace(/\s+/g, "").length;
    if (weight === 0) continue;
    weights.set(bucket, (weights.get(bucket) ?? 0) + weight);
  }

  let bestSize = 10;
  let bestWeight = -1;
  for (const [size, weight] of weights.entries()) {
    if (weight > bestWeight) {
      bestWeight = weight;
      bestSize = size;
    }
  }
  return bestSize;
}

function detectNormalLineGap(
  pagesLines: StructuredLine[][],
  bodyFontSize: number
): number {
  const buckets = new Map<number, number>();
  for (const lines of pagesLines) {
    for (let i = 1; i < lines.length; i += 1) {
      const prev = lines[i - 1];
      const curr = lines[i];
      if (Math.abs(prev.fontSize - bodyFontSize) > 1.5) continue;
      if (Math.abs(curr.fontSize - bodyFontSize) > 1.5) continue;
      const gap = prev.y - curr.y;
      if (gap < bodyFontSize * 0.9 || gap > bodyFontSize * 2.1) continue;
      const rounded = Math.round(gap);
      buckets.set(rounded, (buckets.get(rounded) ?? 0) + 1);
    }
  }

  let bestGap = bodyFontSize * 1.4;
  let bestCount = -1;
  for (const [gap, count] of buckets.entries()) {
    if (count > bestCount) {
      bestCount = count;
      bestGap = gap;
    }
  }
  return bestGap;
}

function detectBodyLeftMargin(
  lines: StructuredLine[],
  bodyFontSize: number
): number {
  const buckets = new Map<number, number>();
  for (const line of lines) {
    if (Math.abs(line.fontSize - bodyFontSize) > 1.5) continue;
    if (line.cells.length !== 1) continue;
    const rounded = Math.round(line.xStart / 4) * 4;
    buckets.set(rounded, (buckets.get(rounded) ?? 0) + 1);
  }
  if (buckets.size === 0) return 48;

  // Prefer the leftmost margin that appears as a real prose column (>= 2 lines, or any wide body line)
  const frequent = Array.from(buckets.entries())
    .filter(([, count]) => count >= 2)
    .map(([x]) => x)
    .sort((a, b) => a - b);
  if (frequent.length > 0) return frequent[0];

  return Array.from(buckets.keys()).sort((a, b) => a - b)[0] ?? 48;
}

interface ColumnCluster {
  minX: number;
  maxX: number;
  anchorX: number;
  centerX: number;
}

function clusterColumnRanges(
  rows: StructuredLine[],
  bodyFontSize: number
): ColumnCluster[] {
  // Prefer data rows (non-centered) first to seed column X boundaries accurately,
  // then attach centered table headers (e.g. "#ID", "Scenario", "System Description") via horizontal overlap!
  const allCells = rows.flatMap((row) => row.cells);
  allCells.sort((a, b) => a.xStart - b.xStart);

  const clusters: { xStarts: number[]; minX: number; maxX: number }[] = [];
  const xStartGap = Math.max(24, bodyFontSize * 2.3);

  for (const cell of allCells) {
    const last = clusters[clusters.length - 1];
    if (!last) {
      clusters.push({ xStarts: [cell.xStart], minX: cell.xStart, maxX: cell.xEnd });
      continue;
    }
    const avgStart =
      last.xStarts.reduce((sum, v) => sum + v, 0) / last.xStarts.length;
    if (Math.abs(cell.xStart - avgStart) <= xStartGap) {
      last.xStarts.push(cell.xStart);
      last.minX = Math.min(last.minX, cell.xStart);
      last.maxX = Math.max(last.maxX, cell.xEnd);
    } else {
      clusters.push({ xStarts: [cell.xStart], minX: cell.xStart, maxX: cell.xEnd });
    }
  }

  return clusters.map((c) => {
    const anchorX = c.xStarts.reduce((sum, v) => sum + v, 0) / c.xStarts.length;
    return {
      minX: c.minX,
      maxX: c.maxX,
      anchorX,
      centerX: (c.minX + c.maxX) / 2,
    };
  });
}

function mapCellToColumn(
  cell: LineCell,
  columns: ColumnCluster[]
): number {
  const cellCenter = (cell.xStart + cell.xEnd) / 2;

  // 1. Prefer exact xStart match (fast path for left-aligned columns)
  let bestStartIdx = 0;
  let bestStartDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < columns.length; i += 1) {
    const dist = Math.abs(cell.xStart - columns[i].anchorX);
    if (dist < bestStartDist) {
      bestStartDist = dist;
      bestStartIdx = i;
    }
  }
  if (bestStartDist <= 28) return bestStartIdx;

  // 2. Fallback to horizontal center / overlap (catches centered headers over wider left-aligned body columns!)
  let bestOverlapIdx = -1;
  let bestOverlapScore = Number.NEGATIVE_INFINITY;
  for (let i = 0; i < columns.length; i += 1) {
    const col = columns[i];
    const overlap = Math.min(cell.xEnd, col.maxX) - Math.max(cell.xStart, col.minX);
    const centerDist = Math.abs(cellCenter - col.centerX);
    if (overlap > 0 && overlap - centerDist * 0.25 > bestOverlapScore) {
      bestOverlapScore = overlap - centerDist * 0.25;
      bestOverlapIdx = i;
    }
  }
  if (bestOverlapIdx >= 0) return bestOverlapIdx;

  return bestStartIdx;
}

function mergeCenteredHeaderColumns(
  headerRow: StructuredLine,
  dataRows: StructuredLine[],
  bodyFontSize: number
): ColumnCluster[] {
  // Seed columns from data rows first ONLY when data rows capture at least as many columns
  // as the first row; otherwise (e.g. "FD_ | Hero | Desc" followed by "003 | - bullet")
  // include headerRow so column 2 never collapses into column 0!
  const baseRows = dataRows.filter((r) => r.cells.length >= 2);
  const maxBaseCols = baseRows.reduce((m, r) => Math.max(m, r.cells.length), 0);
  if (baseRows.length === 0 || maxBaseCols < headerRow.cells.length) {
    return clusterColumnRanges([headerRow, ...dataRows], bodyFontSize);
  }
  const cols = clusterColumnRanges(baseRows, bodyFontSize);
  if (headerRow.cells.length === cols.length) {
    // Expand column horizontal bounds to cover centered header labels cleanly
    for (let i = 0; i < cols.length; i += 1) {
      cols[i].minX = Math.min(cols[i].minX, headerRow.cells[i].xStart);
      cols[i].maxX = Math.max(cols[i].maxX, headerRow.cells[i].xEnd);
      cols[i].centerX = (cols[i].minX + cols[i].maxX) / 2;
    }
  }
  return cols;
}

function isValidJsonBlock(text: string): boolean {
  const t = text.trim();
  if (!((t.startsWith("{") && t.endsWith("}")) || (t.startsWith("[") && t.endsWith("]")))) {
    return false;
  }
  try {
    const parsed = JSON.parse(t);
    return typeof parsed === "object" && parsed !== null;
  } catch {
    return false;
  }
}

function isStandaloneCodeLine(line: StructuredLine): boolean {
  const t = line.text.trim();
  if (!t) return false;
  if (HTTP_LINE_REGEX.test(t)) return true;
  if (/^[{}[\],]+$/.test(t)) return true;
  if (/^"[^"]+"\s*:\s*/.test(t)) return true;
  if (line.isMono && isValidJsonBlock(t)) return true;
  return false;
}

function isTrueFencedCodeStart(
  lines: StructuredLine[],
  index: number
): boolean {
  const line = lines[index];
  if (isStandaloneCodeLine(line)) return true;

  // Monospace inline fragments like "[tauri::command] ." or "./toggle.sh ." belong inline in prose, NOT in dark code blocks!
  if (!line.isMono) return false;
  if (/[.,;:!?]$/.test(line.text.trim()) && line.text.trim().length <= 45) {
    return false;
  }
  if (/^\[[A-Za-z_][\w:]*\]\.?$/.test(line.text.trim())) {
    return false;
  }

  // Require >= 2 consecutive monospace lines to treat non-HTTP/non-JSON monospace text as a fenced block
  const next = lines[index + 1];
  if (next && next.isMono && line.y - next.y <= line.fontSize * 2.4) {
    return true;
  }
  return false;
}

function isTableCandidateRow(line: StructuredLine): boolean {
  if (isPlaceholderImageLine(line)) return false;
  if (line.cells.length < 2) return false;
  if (isStandaloneCodeLine(line)) return false;
  if (extractBulletText(line.text) || extractSubBulletText(line.text)) return false;
  // Exclude numbered section headings like "6.1.1.  Inspection Apps" or "a.  Functional Spec" sitting above tables
  if (
    line.cells.length === 2 &&
    (/^[a-z]\.$/i.test(line.cells[0].text.trim()) ||
      /^\d+(?:\.\d+)+\.?$/.test(line.cells[0].text.trim()))
  ) {
    return false;
  }
  if (
    line.cells.length === 2 &&
    line.cells[0].text.endsWith(":") &&
    line.cells[0].text.length <= 28
  ) {
    return false;
  }
  const avgCellWords =
    line.cells.reduce((sum, c) => sum + c.text.split(/\s+/).length, 0) /
    line.cells.length;
  if (line.cells.length === 2 && avgCellWords > 16 && !line.isBold) {
    return false;
  }
  return true;
}

function joinWrappedText(prev: string, next: string): string {
  const cleanPrev = prev.trim();
  const cleanNext = next.trim();
  if (!cleanPrev) return cleanNext;
  if (!cleanNext) return cleanPrev;

  // Keep compound hyphenated/underscored words/IDs/paths intact without inserting a space:
  // "Click-" + "Through)" -> "Click-Through)", "FD_" + "001" -> "FD_001", "src-" + "tauri/src/lib.rs" -> "src-tauri/src/lib.rs"
  if (/[-_/]$/.test(cleanPrev) && !/\s[-_/]$/.test(cleanPrev)) {
    return tidyInlinePunctuation(`${cleanPrev}${cleanNext}`);
  }
  // Join Rust attribute wrap: "daftar #" + "`[tauri::command]`." -> "daftar `#[tauri::command]`."
  if (/#$/.test(cleanPrev) && /^`?\[/.test(cleanNext)) {
    const inner = cleanNext.replace(/^`/, "");
    const backtickPrefix = cleanNext.startsWith("`") ? "`#" : "#";
    return tidyInlinePunctuation(
      `${cleanPrev.slice(0, -1)}${backtickPrefix}${inner}`
    );
  }

  return tidyInlinePunctuation(`${cleanPrev} ${cleanNext}`);
}

function mergeRowIntoTarget(targetRow: string[], incomingCols: string[]): void {
  for (let c = 0; c < targetRow.length; c += 1) {
    const add = incomingCols[c]?.trim() ?? "";
    if (!add) continue;
    const prev = targetRow[c].trim();
    if (!prev) {
      targetRow[c] = add;
      continue;
    }
    const addBullet =
      c >= 1 ? extractBulletText(add) ?? extractSubBulletText(add) : null;
    if (
      addBullet &&
      (/:$/.test(prev) || /(?:^|<br>)\s*[-*•●]\s+/.test(prev))
    ) {
      targetRow[c] = `${prev}<br>- ${addBullet}`;
      continue;
    }
    targetRow[c] = joinWrappedText(prev, add);
  }
}

function splitLineByVerticalRules(
  spans: TextSpan[],
  vRuleXs: number[]
): LineCell[] | null {
  if (vRuleXs.length < 3 || spans.length === 0) return null;
  const buckets = new Map<number, TextSpan[]>();

  for (const sp of spans) {
    if (sp.str.trim().length === 0) continue;
    const spX = sp.x + Math.min(2, sp.width * 0.1);
    let colIdx = -1;
    for (let i = 0; i < vRuleXs.length - 1; i += 1) {
      if (spX >= vRuleXs[i] - 2 && spX < vRuleXs[i + 1] - 1) {
        colIdx = i;
        break;
      }
    }
    if (colIdx < 0) return null;
    const arr = buckets.get(colIdx) ?? [];
    arr.push(sp);
    buckets.set(colIdx, arr);
  }

  if (buckets.size < 2) return null;

  const cells: LineCell[] = [];
  for (const [, colSpans] of Array.from(buckets.entries()).sort((a, b) => a[0] - b[0])) {
    const ordered = [...colSpans].sort((a, b) => a.x - b.x);
    let totalChars = 0;
    let boldChars = 0;
    let monoChars = 0;
    let weightedSize = 0;
    for (const sp of ordered) {
      const nonWs = sp.str.replace(/\s+/g, "").length;
      totalChars += nonWs;
      weightedSize += sp.fontSize * Math.max(1, nonWs);
      if (sp.isBold) boldChars += nonWs;
      if (sp.isMono) monoChars += nonWs;
    }
    const { plain, rich, startsWithBoldLabel } = buildCellRichText(ordered);
    if (!plain) continue;
    cells.push({
      text: plain,
      richText: rich,
      xStart: ordered[0].x,
      xEnd: ordered[ordered.length - 1].x + ordered[ordered.length - 1].width,
      fontSize: weightedSize / Math.max(1, totalChars),
      isBold: totalChars > 0 && boldChars / totalChars >= 0.7,
      isMono: totalChars > 0 && monoChars / totalChars >= 0.7,
      startsWithBoldLabel,
    });
  }

  return cells.length >= 2 ? cells : null;
}

function getEffectiveRowCells(
  line: StructuredLine,
  vRuleXs: number[]
): LineCell[] {
  if (vRuleXs.length >= 3) {
    const split = splitLineByVerticalRules(line.spans, vRuleXs);
    if (split && split.length >= line.cells.length) {
      return split;
    }
  }
  return line.cells;
}

function tryConsumeTableBlock(
  lines: StructuredLine[],
  startIndex: number,
  bodyFontSize: number,
  vRuleXs: number[],
  inheritedHeader: string[] | null
): {
  kind: "table";
  headerKey: string;
  headerRow: string[];
  bodyRows: string[][];
  nextIndex: number;
  mergedLines: number;
} | {
  kind: "labeled";
  text: string;
  nextIndex: number;
  mergedLines: number;
} | null {
  const first = lines[startIndex];
  if (!isTableCandidateRow(first)) return null;
  if (isPlaceholderImageLine(first) || isStandaloneCodeLine(first)) return null;

  // Look ahead to gather rows belonging to this table region
  const regionRows: StructuredLine[] = [];
  for (let p = startIndex; p < lines.length; p += 1) {
    const line = lines[p];
    if (p > startIndex && lines[p - 1].y - line.y > bodyFontSize * 4.2) break;
    if (isStandaloneCodeLine(line) || isPlaceholderImageLine(line)) break;
    if (line.cells.length === 1 && isAllCapsBanner(line.text)) break;
    if (p > startIndex && line.fontSize > bodyFontSize * 1.18 && line.isBold) {
      break;
    }
    if (isTableCandidateRow(line)) {
      regionRows.push(line);
      continue;
    }
    if (
      regionRows.length >= 1 &&
      line.cells.length === 1 &&
      lines[p - 1].y - line.y <= bodyFontSize * 2.1
    ) {
      // Stop peeking past a standalone single-cell group banner ("Approval", "Request Stock")
      const prevFirstCell = regionRows[regionRows.length - 1].cells[0]?.text.trim() ?? "";
      if (REQUIREMENT_ID_REGEX.test(prevFirstCell) && line.text.split(/\s+/).length <= 5) {
        break;
      }
      continue;
    }
    break;
  }

  if (regionRows.length === 0) return null;

  // Build initial column bounds, preferring real vertical table border X coords when available!
  const effectiveRegionRows = regionRows.map((row) => ({
    ...row,
    cells: getEffectiveRowCells(row, vRuleXs),
  }));

  const firstPrimaryCell = effectiveRegionRows[0].cells[0]?.text.trim() ?? "";
  const firstRowLooksLikeIdData =
    REQUIREMENT_ID_REGEX.test(firstPrimaryCell) ||
    /^[A-Z]{1,6}[_-]$/i.test(firstPrimaryCell);
  const firstRowLooksLikeTdParam =
    isTdKeyValueHeader(inheritedHeader) &&
    TD_PARAM_KEY_REGEX.test(stripMdBold(firstPrimaryCell));
  const tdNeedsBlankIndexCol =
    firstRowLooksLikeTdParam &&
    Boolean(inheritedHeader) &&
    inheritedHeader?.length === 3 &&
    effectiveRegionRows[0].cells.length === 2;
  const inheritedHeaderKey = inheritedHeader
    ? inheritedHeader.map((h) => h.toLowerCase().trim()).join("|")
    : "";
  const firstRowKey = effectiveRegionRows[0].cells
    .map((c) => escapeMarkdownCell(c.richText).toLowerCase())
    .join("|");

  // Inherit the active table header (e.g. "#ID | Function | Detail Requirement" OR
  // "Index | Parameter | Value" when a TD API spec table continues on page 2 with blank Index!)
  const shouldInheritHeader =
    Boolean(inheritedHeader) &&
    firstRowKey !== inheritedHeaderKey &&
    ((effectiveRegionRows[0].cells.length === inheritedHeader?.length &&
      firstRowLooksLikeIdData) ||
      (firstRowLooksLikeTdParam &&
        (effectiveRegionRows[0].cells.length === inheritedHeader?.length ||
          tdNeedsBlankIndexCol)));

  if (regionRows.length < 2 && !shouldInheritHeader) return null;

  let columns: ColumnCluster[];
  if (shouldInheritHeader && regionRows.length === 1 && inheritedHeader) {
    columns = effectiveRegionRows[0].cells.map((cell) => ({
      minX: cell.xStart,
      maxX: cell.xEnd,
      anchorX: cell.xStart,
      centerX: (cell.xStart + cell.xEnd) / 2,
    }));
  } else {
    columns = mergeCenteredHeaderColumns(
      effectiveRegionRows[0],
      effectiveRegionRows.slice(1),
      bodyFontSize
    );
  }
  if (columns.length < 2 || columns.length > 10) return null;

  // For TD continuation pages where the blank "Index" column has zero text spans,
  // prepend a synthetic empty col-0 anchor so Parameter & Value land in cols [1] and [2]!
  if (tdNeedsBlankIndexCol && columns.length === 2) {
    const paramMinX = columns[0].minX;
    columns = [
      {
        minX: Math.max(0, paramMinX - 45),
        maxX: Math.max(0, paramMinX - 2),
        anchorX: Math.max(0, paramMinX - 35),
        centerX: Math.max(0, paramMinX - 20),
      },
      ...columns,
    ];
  }

  const anchorTolerance = Math.max(24, bodyFontSize * 2.4);

  if (!(shouldInheritHeader && regionRows.length === 1)) {
    let alignedMultiRowCount = 0;
    for (const row of effectiveRegionRows) {
      const mappedCols = new Set(
        row.cells.map((cell) => mapCellToColumn(cell, columns))
      );
      if (mappedCols.size >= 2) alignedMultiRowCount += 1;
    }
    if (alignedMultiRowCount < 2) return null;
  }

  // Build rows with proper multi-column continuation merging AND clean splits on banners / repeated headers!
  const matrix: string[][] = [];
  let firstHeaderKey = "";
  if (shouldInheritHeader && inheritedHeader && columns.length === inheritedHeader.length) {
    matrix.push([...inheritedHeader]);
    firstHeaderKey = inheritedHeaderKey;
  }
  let mergedLines = 0;
  let lastAcceptedY = first.y;
  let cursor = startIndex;
  let multiRowCount = matrix.length > 0 ? 1 : 0;

  while (cursor < lines.length) {
    const line = lines[cursor];
    const yGap = cursor === startIndex ? 0 : lastAcceptedY - line.y;

    if (isPlaceholderImageLine(line)) break;
    if (line.cells.length === 1 && isAllCapsBanner(line.text)) break;
    if (cursor > startIndex && yGap > bodyFontSize * 4.2) break;
    if (isStandaloneCodeLine(line)) break;
    if (cursor > startIndex && line.fontSize > bodyFontSize * 1.18 && line.isBold) {
      break;
    }

    if (isTableCandidateRow(line)) {
      const rowCells = getEffectiveRowCells(line, vRuleXs);
      const cols = Array.from({ length: columns.length }, () => "");
      if (
        matrix.length === 0 &&
        !tdNeedsBlankIndexCol &&
        rowCells.length === columns.length
      ) {
        for (let ci = 0; ci < columns.length; ci += 1) {
          cols[ci] = rowCells[ci].richText;
        }
      } else {
        for (const cell of rowCells) {
          const colIdx = mapCellToColumn(cell, columns);
          cols[colIdx] = cols[colIdx]
            ? joinWrappedText(cols[colIdx], cell.richText)
            : cell.richText;
        }
      }

      // Stop if a repeated identical table header row appears mid-table (e.g. second "#ID | Menu | Function..." block)
      const rowHeaderKey = cols.map((c) => escapeMarkdownCell(c).toLowerCase()).join("|");
      if (matrix.length >= 2 && firstHeaderKey && rowHeaderKey === firstHeaderKey) {
        break;
      }

      const hasEmptyPrimaryCol = cols[0].trim().length === 0;
      const hasAnyOtherCol = cols.slice(1).some((c) => c.trim().length > 0);
      const prevRow = matrix.length >= 1 ? matrix[matrix.length - 1] : null;
      const prevPrimaryCell = prevRow ? (prevRow[0] ?? "").trim() : "";
      const isNewTdParamRow =
        TD_PARAM_KEY_REGEX.test(stripMdBold(cols[1] ?? "")) ||
        TD_PARAM_KEY_REGEX.test(stripMdBold(cols[0] ?? ""));
      // Handle narrow #ID column wrapping ("FD_" on line 1, "001" / "003" on line 2!)
      const isWrappedIdContinuation =
        Boolean(prevRow) &&
        /^[A-Z]{1,6}[_-]$/i.test(prevPrimaryCell) &&
        /^\d{1,5}$/.test(cols[0].trim());

      // Universal wrapped-row guard (fixes diag-2.txt "Tab / History / of" | wrapped lowercase prose!):
      // When previous row's last text column does NOT end with sentence punctuation and this row's
      // last text column starts with a lowercase letter at tight line spacing (never a new table row!),
      // merge all columns straight into prevRow instead of creating a fake multi-row table!
      const lastColIdx = columns.length - 1;
      const prevLastText = prevRow ? (prevRow[lastColIdx] ?? "").trim() : "";
      const currLastText = (cols[lastColIdx] ?? "").trim();
      const prevPrimaryIsId =
        REQUIREMENT_ID_REGEX.test(prevPrimaryCell) ||
        /^[A-Z]{1,6}[_-]$/i.test(prevPrimaryCell);
      const currPrimaryIsId = REQUIREMENT_ID_REGEX.test(cols[0].trim());
      const isLowercaseProseContinuation =
        Boolean(prevRow) &&
        !isNewTdParamRow &&
        yGap <= bodyFontSize * 1.9 &&
        !currPrimaryIsId &&
        !prevPrimaryIsId &&
        !/[.!?:]$/.test(prevLastText) &&
        /^[a-z]/.test(currLastText) &&
        currLastText.length > 0;

      if (
        (!isNewTdParamRow &&
          (matrix.length >= 2 || prevPrimaryIsId) &&
          hasEmptyPrimaryCol &&
          hasAnyOtherCol) ||
        isWrappedIdContinuation ||
        isLowercaseProseContinuation
      ) {
        mergeRowIntoTarget(matrix[matrix.length - 1], cols);
        mergedLines += 1;
        multiRowCount += 1;
        lastAcceptedY = line.y;
        cursor += 1;
        continue;
      }

      matrix.push(cols);
      if (matrix.length === 1) {
        firstHeaderKey = cols
          .map((c) => escapeMarkdownCell(c).toLowerCase())
          .join("|");
      }
      multiRowCount += 1;
      lastAcceptedY = line.y;
      cursor += 1;
      continue;
    }

    // Single-cell line inside table region: wrapped cell continuation, bullet list inside a cell,
    // OR a section sub-banner ("Approval", "Request Stock")!
    if (
      matrix.length >= 1 &&
      line.cells.length === 1 &&
      !SECTION_NUMBER_REGEX.test(line.text)
    ) {
      const cell = line.cells[0];
      const colIdx = mapCellToColumn(cell, columns);
      const dist = Math.abs(cell.xStart - columns[colIdx].anchorX);
      const prevRow = matrix[matrix.length - 1];
      const prevPrimaryText = (prevRow[0] ?? "").trim();
      const prevPrimaryIsId =
        REQUIREMENT_ID_REGEX.test(prevPrimaryText) ||
        /^[A-Z]{1,6}[_-]$/i.test(prevPrimaryText);
      const isBulletLine = Boolean(
        extractBulletText(cell.text) || extractSubBulletText(cell.text)
      );
      const isRightColumnBulletContinuation =
        isBulletLine &&
        colIdx >= 1 &&
        dist <= anchorTolerance &&
        yGap <= bodyFontSize * 2.1 &&
        (prevRow[colIdx] ?? "").trim().length > 0 &&
        (/:$/.test((prevRow[colIdx] ?? "").trim()) ||
          /(?:^|<br>)\s*[-*•●]\s+/.test((prevRow[colIdx] ?? "").trim()));

      if (isRightColumnBulletContinuation) {
        const bulletText =
          extractBulletText(cell.richText) ??
          extractSubBulletText(cell.richText) ??
          cell.richText.replace(/^[-–—•●*]\s+/, "").trim();
        prevRow[colIdx] = `${prevRow[colIdx].trim()}<br>- ${bulletText}`;
        mergedLines += 1;
        lastAcceptedY = line.y;
        cursor += 1;
        continue;
      }

      if (isBulletLine) {
        break;
      }
      // Merge wrapped ID suffix like "FD_" + "001" even if it is the last row before a page break!
      const isWrappedIdSuffix =
        colIdx === 0 &&
        /^[A-Z]{1,6}[_-]$/i.test(prevPrimaryText) &&
        /^\d{1,5}$/.test(cell.text.trim());

      // Detect merged full-width sub-banner row (e.g. "Approval", "Request Stock", "Dashboard Monitoring")
      const nextLine = lines[cursor + 1];
      const nextIsTableRow =
        Boolean(nextLine) &&
        isTableCandidateRow(nextLine) &&
        line.y - nextLine.y <= bodyFontSize * 3.0;
      const looksLikeSubBanner =
        !isWrappedIdSuffix &&
        colIdx === 0 &&
        prevPrimaryIsId &&
        nextIsTableRow &&
        cell.text.length <= 50 &&
        !/[.!?,]$/.test(cell.text) &&
        cell.text.split(/\s+/).length <= 6;

      if (looksLikeSubBanner) {
        break;
      }

      if (yGap <= bodyFontSize * 2.1) {
        const isRightColumnContinuation = colIdx >= 1 && dist <= anchorTolerance;
        const canMergeCol0 =
          colIdx === 0 &&
          (isWrappedIdSuffix ||
            (dist <= anchorTolerance && nextIsTableRow && !prevPrimaryIsId));

        if (isRightColumnContinuation || canMergeCol0) {
          prevRow[colIdx] = prevRow[colIdx]
            ? joinWrappedText(prevRow[colIdx], cell.richText)
            : cell.richText;
          mergedLines += 1;
          lastAcceptedY = line.y;
          cursor += 1;
          continue;
        }
      }
    }

    break;
  }

  // If all lines collapsed cleanly into 1 single wrapped row:
  // - 2-col non-ID label block (e.g. "Tab / History / of" + prose) -> "**Label:** description"
  // - 3-col wrapped ID row (e.g. "FD_003" | "Hero Section" | "Desc...") -> "**FD_003 — Hero Section:** Desc..."
  if (matrix.length === 1 && multiRowCount >= 2) {
    const filled = columns
      .map((_, colIdx) => escapeMarkdownCell(matrix[0][colIdx] ?? ""))
      .filter((c) => c.length > 0);
    const firstLooksLikeId =
      filled.length > 0 &&
      (REQUIREMENT_ID_REGEX.test(filled[0]) || /^[A-Z]{1,6}[_-]/i.test(filled[0]));
    if (filled.length === 2 && columns.length === 2 && !firstLooksLikeId) {
      return {
        kind: "labeled",
        text: `**${filled[0].replace(/:$/, "")}:** ${filled[1]}`,
        nextIndex: cursor,
        mergedLines,
      };
    }
    if (filled.length >= 3 && firstLooksLikeId) {
      return {
        kind: "labeled",
        text: `**${filled[0]} — ${filled[1]}:** ${filled.slice(2).join(" ")}`,
        nextIndex: cursor,
        mergedLines,
      };
    }
    if (filled.length >= 1) {
      return {
        kind: "labeled",
        text: filled.join(" "),
        nextIndex: cursor,
        mergedLines,
      };
    }
  }

  if (multiRowCount < 2 || matrix.length < 2) return null;

  const nonEmptyColIndices = columns
    .map((_, colIdx) => colIdx)
    .filter((colIdx) => matrix.some((row) => (row[colIdx] ?? "").trim().length > 0));

  if (nonEmptyColIndices.length < 2) return null;

  const normalized = matrix.map((row) =>
    nonEmptyColIndices.map((colIdx) => escapeMarkdownCell(row[colIdx] ?? ""))
  );

  const headerRow = normalized[0];
  const bodyRows = normalized.slice(1);
  const headerKey = headerRow.map((h) => h.toLowerCase().trim()).join("|");

  return {
    kind: "table",
    headerKey,
    headerRow,
    bodyRows,
    nextIndex: cursor,
    mergedLines,
  };
}

function getHeadingLevel(
  line: StructuredLine,
  bodyFontSize: number
): 1 | 2 | 3 | 4 | null {
  if (isPlaceholderImageLine(line)) return null;
  if (line.isMono) return null;
  const text = line.text.trim();
  if (text.length === 0 || text.length > 130) return null;
  if (extractBulletText(text) || extractSubBulletText(text)) return null;
  if (INLINE_LABEL_REGEX.test(text)) return null;
  if (line.startsWithBoldLabel) return null;
  if (/[.!?]$/.test(text) && text.length > 60) return null;

  const ratio = line.fontSize / Math.max(1, bodyFontSize);

  if (ratio >= 1.55) return 1;
  if (ratio >= 1.25) return 2;
  if (ratio >= 1.12) return 3;

  // Catch full-width ALL-CAPS section banners (e.g. "GENERAL FUNCTION", "INVENTORY FUNCTION")
  if (line.cells.length === 1 && isAllCapsBanner(text)) {
    return 3;
  }

  // Catch Google Docs / Word numbered section titles even when embedded font omits bold flag
  if (text.length <= 100 && line.xStart <= 125 && !/[.,;:]$/.test(text)) {
    if (MULTI_NUM_HEADING_REGEX.test(text)) {
      const depth = text.match(/^\d+(?:\.\d+)*/)?.[0].split(".").length ?? 2;
      return depth === 2 ? 3 : 4;
    }
    if (LETTER_SUBHEADING_REGEX.test(text) && line.cells.length <= 2) {
      return 4;
    }
  }

  // Catch major numbered top-level section title like "6. Business Requirement" even when bold flag is omitted
  if (
    line.xStart <= 80 &&
    /^\d{1,2}\.\s+[A-Z][^\n]{2,70}$/.test(text) &&
    !/[.,;:]$/.test(text)
  ) {
    return 2;
  }

  if (line.isBold && text.length <= 95 && !/[.,;:]$/.test(text)) {
    if (SECTION_NUMBER_REGEX.test(text)) {
      const depth = text.match(/^\d+(?:\.\d+)*/)?.[0].split(".").length ?? 1;
      if (depth === 1) return 2;
      if (depth === 2) return 3;
      return 4;
    }
    if (line.cells.length === 1 && text.split(/\s+/).length <= 10) {
      return 3;
    }
  }

  return null;
}

function cleanHeadingText(text: string): string {
  return text.replace(/[:\s]+$/, "").trim();
}

function formatInlineLabelLine(richText: string, plainText: string): string {
  if (richText.startsWith("**")) return richText;
  const match = plainText.match(
    /^(note|notes|catatan|keterangan|example|contoh|status|input|output|url|method|endpoint|header|headers|parameter|parameters|params|request|response|author|penulis|reviewer|tanggal|date|versi|version|dokumen|document|lampiran|referensi|reference)\s*:\s*(.*)$/i
  );
  if (!match) return richText;
  const label = match[1].trim();
  const value = match[2].trim();
  // Preserve inline code from richText after the first colon
  const colonIdx = richText.indexOf(":");
  const richValue = colonIdx >= 0 ? richText.slice(colonIdx + 1).trim() : value;
  return richValue ? `**${label}:** ${richValue}` : `**${label}:**`;
}

function isLikelyUnmarkedBulletLine(
  line: StructuredLine,
  bodyLeftMargin: number,
  bodyFontSize: number
): boolean {
  if (line.cells.length !== 1) return false;
  if (line.isBold) return false;
  if (Math.abs(line.fontSize - bodyFontSize) > 1.5) return false;
  if (extractBulletText(line.text) || ORDERED_REGEX.test(line.text)) {
    return false;
  }
  // Vector-drawn PDF bullets (circle/square paths detected from getOperatorList)
  // OR indented lines that start with a bold label ("**Topic:** details").
  return (
    line.hasVectorBullet ||
    (line.xStart >= bodyLeftMargin + 8 && line.startsWithBoldLabel)
  );
}

function formatCodeBlockBlocks(
  codeEntries: StructuredLine[],
  lineFontSize: number
): DocBlock[] {
  const minCodeX = Math.min(...codeEntries.map((entry) => entry.xStart));
  const charWidth = Math.max(4.5, lineFontSize * 0.6);

  const lines = codeEntries.map((entry) => {
    const indentSpaces = Math.min(
      24,
      Math.max(0, Math.round((entry.xStart - minCodeX) / charWidth))
    );
    return `${" ".repeat(indentSpaces)}${entry.text}`;
  });

  if (lines.length >= 2 && HTTP_LINE_REGEX.test(lines[0].trim())) {
    const httpLine = lines[0].trim();
    const restText = lines.slice(1).join("\n").trim();
    if (restText.startsWith("{") || restText.startsWith("[")) {
      let jsonBody = restText;
      if (isValidJsonBlock(restText)) {
        jsonBody = JSON.stringify(JSON.parse(restText), null, 2);
      } else {
        const bodyLines = lines.slice(1);
        const minBodyIndent = Math.min(
          ...bodyLines
            .filter((l) => l.trim().length > 0)
            .map((l) => l.match(/^ */)?.[0].length ?? 0)
        );
        jsonBody = bodyLines.map((l) => l.slice(minBodyIndent)).join("\n");
      }
      return [
        { kind: "code", lang: "http", code: httpLine },
        { kind: "code", lang: "json", code: jsonBody },
      ];
    }
  }

  const rawCode = lines.join("\n");
  const trimmed = rawCode.trim();

  if (isValidJsonBlock(trimmed)) {
    return [
      { kind: "code", lang: "json", code: JSON.stringify(JSON.parse(trimmed), null, 2) },
    ];
  }

  if (HTTP_LINE_REGEX.test(trimmed)) {
    return [{ kind: "code", lang: "http", code: trimmed }];
  }

  return [{ kind: "code", lang: "", code: rawCode }];
}

function mergeCrossPageTables(blocks: DocBlock[]): DocBlock[] {
  const result: DocBlock[] = [];
  for (const block of blocks) {
    if (block.kind === "pageBreak") {
      result.push(block);
      continue;
    }

    if (block.kind === "table" && result.length >= 2) {
      const last = result[result.length - 1];
      const beforeLast = result[result.length - 2];
      // Merge table split across a page boundary when the exact header repeats immediately
      if (
        last.kind === "pageBreak" &&
        beforeLast.kind === "table" &&
        beforeLast.headerKey === block.headerKey
      ) {
        beforeLast.bodyRows.push(...block.bodyRows);
        result.pop(); // remove pageBreak
        continue;
      }
    }

    result.push(block);
  }
  return result.filter((b) => b.kind !== "pageBreak");
}

function normalizeHeadingHierarchy(blocks: DocBlock[]): DocBlock[] {
  let seenH1 = false;
  let lastLevel = 1;

  return blocks.map((block) => {
    if (block.kind !== "heading") return block;

    if (!seenH1 && block.level === 1) {
      seenH1 = true;
      lastLevel = 1;
      return block;
    }

    const targetRaw = block.level === 1 ? 2 : block.level;
    const clamped = Math.min(targetRaw, lastLevel + 1) as 2 | 3 | 4;
    const finalLevel = Math.max(2, clamped) as 2 | 3 | 4;
    lastLevel = finalLevel;
    return { ...block, level: finalLevel };
  });
}

function serializeBlocks(blocks: DocBlock[]): {
  bodyMarkdown: string;
  headingCount: number;
  tableCount: number;
  codeBlockCount: number;
  listItemCount: number;
} {
  let headingCount = 0;
  let tableCount = 0;
  let codeBlockCount = 0;
  let listItemCount = 0;

  const chunks: string[] = [];
  for (const block of blocks) {
    if (block.kind === "heading") {
      chunks.push(`${"#".repeat(block.level)} ${block.text}`);
      headingCount += 1;
    } else if (block.kind === "table") {
      const sep = block.headerRow.map(() => "---");
      chunks.push(
        [
          `| ${block.headerRow.join(" | ")} |`,
          `| ${sep.join(" | ")} |`,
          ...block.bodyRows.map((row) => `| ${row.join(" | ")} |`),
        ].join("\n")
      );
      tableCount += 1;
    } else if (block.kind === "code") {
      chunks.push(`\`\`\`${block.lang}\n${block.code}\n\`\`\``);
      codeBlockCount += 1;
    } else if (block.kind === "ul") {
      chunks.push(
        block.items
          .map((item) => (item.startsWith("  - ") ? item : `- ${item}`))
          .join("\n")
      );
      listItemCount += block.items.length;
    } else if (block.kind === "ol") {
      chunks.push(
        block.items
          .map((item, idx) => `${block.startNum + idx}. ${item}`)
          .join("\n")
      );
      listItemCount += block.items.length;
    } else if (block.kind === "image") {
      chunks.push(
        `> **[Gambar / Mockup UI — hal. ${block.pageNum}, ${block.width}×${block.height} pt]** *(perlu review visual)*`
      );
    } else if (block.kind === "paragraph") {
      chunks.push(block.text);
    }
  }

  const bodyMarkdown = chunks
    .join("\n\n")
    .replace(/[ \t]+$/gm, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return {
    bodyMarkdown,
    headingCount,
    tableCount,
    codeBlockCount,
    listItemCount,
  };
}

export async function convertPdfToMarkdown(
  pdfBuffer: Uint8Array,
  options: ConvertPdfOptions
): Promise<PdfConversionResult> {
  const startedAt = Date.now();
  const cleanBase = sanitizeBaseName(options.sourceFilename);
  const sourcePdf = `${cleanBase}.pdf`;
  const versionLabel = options.versionLabel?.trim() || "draft";
  const versionSuffix = options.versionLabel?.trim()
    ? `_${options.versionLabel.trim().replace(/[^\w.\-]+/g, "_")}`
    : "";
  const filename = `${cleanBase}${versionSuffix}.md`;
  const includeFrontmatter = options.includeFrontmatter ?? true;

  if (!pdfBuffer || pdfBuffer.byteLength === 0) {
    throw new Error("File PDF kosong.");
  }

  if (!hasPdfMagicHeader(pdfBuffer)) {
    throw new Error(
      "File bukan dokumen PDF yang valid (header %PDF- tidak ditemukan)."
    );
  }

  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(pdfBuffer),
    useSystemFonts: true,
    disableFontFace: true,
    verbosity: 0,
  });

  const pdfDoc = await loadingTask.promise;
  const warnings: string[] = [];
  const metadata: PdfConversionMetadata = {};
  let strippedWatermarkSpans = 0;

  try {
    try {
      const meta = await pdfDoc.getMetadata();
      const info = (meta?.info ?? {}) as Record<string, unknown>;
      if (typeof info.Title === "string" && info.Title.trim()) {
        metadata.pdfTitle = cleanPdfText(info.Title).trim();
      }
      if (typeof info.Author === "string" && info.Author.trim()) {
        metadata.pdfAuthor = cleanPdfText(info.Author).trim();
      }
      if (typeof info.Subject === "string" && info.Subject.trim()) {
        metadata.pdfSubject = cleanPdfText(info.Subject).trim();
      }
      if (typeof info.Creator === "string" && info.Creator.trim()) {
        metadata.pdfCreator = cleanPdfText(info.Creator).trim();
      }
    } catch {
      // Optional metadata
    }

    const pageStart =
      typeof options.startPage === "number" && options.startPage > 0
        ? Math.min(pdfDoc.numPages, Math.floor(options.startPage))
        : 1;
    const pageLimit =
      typeof options.maxPages === "number" && options.maxPages > 0
        ? Math.min(pdfDoc.numPages, Math.floor(options.maxPages))
        : pdfDoc.numPages;
    const analyzedPageCount = Math.max(0, pageLimit - pageStart + 1);

    const pagesLines: StructuredLine[][] = [];
    const pageVRuleXs: number[][] = [];
    for (let pageNum = pageStart; pageNum <= pageLimit; pageNum += 1) {
      const page = await pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1 });
      const textContent = await page.getTextContent();
      // Populate page.commonObjs (for bold/italic fonts), vector-drawn bullets, and large UI mockup images!
      let vectorBullets: VectorBulletPoint[] = [];
      let largeImages: ImagePlaceholderPoint[] = [];
      let vRuleXs: number[] = [];
      try {
        const opList = await page.getOperatorList();
        const graphics = extractPageGraphics(opList, pdfjs.OPS, pageNum);
        vectorBullets = graphics.vectorBullets;
        largeImages = graphics.largeImages;
        vRuleXs = graphics.vRuleXs;
      } catch {
        // Fallback to fontName/fontFamily regex if operator list fails
      }
      const styles = (textContent.styles ?? {}) as Record<
        string,
        PdfStyleLike | undefined
      >;

      const fontMetaCache = new Map<
        string,
        { isBold: boolean; isItalic: boolean; isMono: boolean }
      >();

      const getFontMeta = (fontName: string) => {
        const cached = fontMetaCache.get(fontName);
        if (cached) return cached;

        const styleFamily = styles[fontName]?.fontFamily ?? "";
        const fontHint = `${fontName} ${styleFamily}`;
        let isBold = BOLD_FONT_REGEX.test(fontHint);
        let isItalic = ITALIC_FONT_REGEX.test(fontHint);
        let isMono = MONO_FONT_REGEX.test(fontHint);

        if (fontName && page.commonObjs.has(fontName)) {
          try {
            const fontObj = page.commonObjs.get(fontName) as {
              bold?: boolean;
              italic?: boolean;
              name?: string;
            };
            if (fontObj) {
              if (typeof fontObj.bold === "boolean") isBold = isBold || fontObj.bold;
              if (typeof fontObj.italic === "boolean") {
                isItalic = isItalic || fontObj.italic;
              }
              if (typeof fontObj.name === "string") {
                isBold = isBold || BOLD_FONT_REGEX.test(fontObj.name);
                isItalic = isItalic || ITALIC_FONT_REGEX.test(fontObj.name);
                isMono = isMono || MONO_FONT_REGEX.test(fontObj.name);
              }
            }
          } catch {
            // Keep regex fallback
          }
        }

        const meta = { isBold, isItalic, isMono };
        fontMetaCache.set(fontName, meta);
        return meta;
      };

      const spans: TextSpan[] = [];
      for (const rawItem of textContent.items as PdfTextItemLike[]) {
        if (!rawItem || typeof rawItem.str !== "string" || !rawItem.transform) {
          continue;
        }
        const transform = rawItem.transform;
        if (rawItem.str.trim().length > 0 && isRotatedWatermark(transform)) {
          strippedWatermarkSpans += 1;
          continue;
        }

        const scaleX = Math.abs(transform[0] ?? 0);
        const scaleY = Math.abs(transform[3] ?? 0);
        const fontSize = Math.max(scaleX, scaleY, rawItem.height ?? 0, 8);
        const fontName = rawItem.fontName ?? "";
        const fontMeta = getFontMeta(fontName);

        spans.push({
          str: rawItem.str,
          x: transform[4] ?? 0,
          y: transform[5] ?? 0,
          width:
            typeof rawItem.width === "number" && rawItem.width > 0
              ? rawItem.width
              : rawItem.str.length * fontSize * 0.48,
          fontSize,
          fontName,
          isBold: fontMeta.isBold,
          isItalic: fontMeta.isItalic,
          isMono: fontMeta.isMono,
        });
      }

      const pageLines = groupSpansIntoLines(
        spans,
        pageNum,
        viewport.width,
        viewport.height
      );
      attachVectorBullets(pageLines, vectorBullets);
      // Insert large mockup/diagram image placeholders in exact vertical reading order
      for (const img of largeImages) {
        pageLines.push({
          pageNum,
          pageWidth: viewport.width,
          pageHeight: viewport.height,
          y: img.y,
          xStart: img.x,
          xEnd: img.x + img.width,
          fontSize: 9,
          isBold: false,
          isMono: false,
          startsWithBoldLabel: false,
          hasVectorBullet: false,
          imageMeta: { width: img.width, height: img.height, pageNum },
          text: "",
          richText: "",
          cells: [],
          spans: [],
        });
      }
      pageLines.sort((a, b) => b.y - a.y);
      // Keep wrapped requirement-ID rows intact when a right-column UI mockup image's top edge
      // falls between line 1 ("FD_") and line 2 ("003") of the exact same row (diag_p9.txt p.9 y=505/501/495)!
      for (let k = 0; k + 2 < pageLines.length; k += 1) {
        const prefixLine = pageLines[k];
        const maybeImg = pageLines[k + 1];
        const suffixLine = pageLines[k + 2];
        if (!maybeImg.imageMeta || prefixLine.imageMeta || suffixLine.imageMeta) {
          continue;
        }
        const prefixFirst = prefixLine.cells[0]?.text.trim() ?? "";
        const suffixFirst = suffixLine.cells[0]?.text.trim() ?? "";
        const isSplitIdPair =
          /^[A-Z]{1,6}[_-]$/i.test(prefixFirst) &&
          /^\d{1,5}$/.test(suffixFirst) &&
          prefixLine.y - suffixLine.y <= Math.max(prefixLine.fontSize, suffixLine.fontSize) * 2.5 &&
          maybeImg.xStart > prefixLine.xStart + 25;
        if (!isSplitIdPair) continue;

        let insertAfter = k + 2;
        while (
          insertAfter + 1 < pageLines.length &&
          !pageLines[insertAfter + 1].imageMeta &&
          pageLines[insertAfter + 1].cells.length === 1 &&
          pageLines[insertAfter + 1].xStart < maybeImg.xStart - 10 &&
          pageLines[insertAfter].y - pageLines[insertAfter + 1].y <=
            Math.max(pageLines[insertAfter].fontSize, pageLines[insertAfter + 1].fontSize) * 2.2
        ) {
          insertAfter += 1;
        }
        pageLines.splice(k + 1, 1);
        pageLines.splice(insertAfter, 0, maybeImg);
      }
      pagesLines.push(pageLines);
      pageVRuleXs.push(vRuleXs);
      page.cleanup();
    }

    const { cleanedPages, strippedHeaderFooterLines, strippedTocLines } =
      stripNoiseAndHeaders(pagesLines, analyzedPageCount);
    const allLines = cleanedPages.flat();
    const bodyFontSize = detectBodyFontSize(allLines);
    const normalLineGap = detectNormalLineGap(cleanedPages, bodyFontSize);
    const bodyLeftMargin = detectBodyLeftMargin(allLines, bodyFontSize);
    const wrapGapLimit = Math.max(bodyFontSize * 1.65, normalLineGap * 1.24);

    const blocks: DocBlock[] = [];
    let detectedTitle = "";
    let mergedTableLines = 0;
    let lastTableHeader: string[] | null = null;

    for (let pageIdx = 0; pageIdx < cleanedPages.length; pageIdx += 1) {
      if (pageIdx > 0) {
        blocks.push({ kind: "pageBreak" });
      }

      const lines = cleanedPages[pageIdx];
      const vRuleXs = pageVRuleXs[pageIdx] ?? [];
      let i = 0;
      while (i < lines.length) {
        const line = lines[i];

        // 0. Large embedded UI mockup / diagram image placeholder
        if (line.imageMeta) {
          blocks.push({
            kind: "image",
            pageNum: line.imageMeta.pageNum,
            width: line.imageMeta.width,
            height: line.imageMeta.height,
          });
          i += 1;
          continue;
        }

        // 1. Table block (strict alignment + vertical border column split + grouped banner splits)
        const tableResult = tryConsumeTableBlock(
          lines,
          i,
          bodyFontSize,
          vRuleXs,
          lastTableHeader
        );
        if (tableResult) {
          if (tableResult.kind === "labeled") {
            blocks.push({ kind: "paragraph", text: tableResult.text });
          } else {
            blocks.push({
              kind: "table",
              headerKey: tableResult.headerKey,
              headerRow: tableResult.headerRow,
              bodyRows: tableResult.bodyRows,
            });
            lastTableHeader = tableResult.headerRow;
          }
          mergedTableLines += tableResult.mergedLines;
          i = tableResult.nextIndex;
          continue;
        }

        // 2. Real fenced code / HTTP / JSON block (never single inline mono fragments!)
        if (isTrueFencedCodeStart(lines, i)) {
          const codeEntries: StructuredLine[] = [line];
          let j = i + 1;
          while (j < lines.length) {
            const next = lines[j];
            const yGap = lines[j - 1].y - next.y;
            if ((!isStandaloneCodeLine(next) && !next.isMono) || yGap > bodyFontSize * 2.6) {
              break;
            }
            codeEntries.push(next);
            j += 1;
          }

          blocks.push(...formatCodeBlockBlocks(codeEntries, line.fontSize));
          i = j;
          continue;
        }

        // 3. Heading
        const headingLevel = getHeadingLevel(line, bodyFontSize);
        if (headingLevel) {
          const headingText = cleanHeadingText(line.text);
          if (headingLevel === 1 && !detectedTitle) {
            detectedTitle = headingText;
          }
          blocks.push({ kind: "heading", level: headingLevel, text: headingText });
          i += 1;
          continue;
        }

        // 4. Bullet list (explicit bullet glyph, arrow sub-bullet, OR vector-drawn bullet)
        const explicitBullet = extractBulletText(line.richText);
        const subBullet = !explicitBullet ? extractSubBulletText(line.richText) : null;
        const unmarkedBullet =
          !explicitBullet &&
          !subBullet &&
          isLikelyUnmarkedBulletLine(line, bodyLeftMargin, bodyFontSize);

        if (explicitBullet || subBullet || unmarkedBullet) {
          const items: string[] = [
            explicitBullet ?? subBullet ?? line.richText.trim(),
          ];
          let lastWasSubBullet = Boolean(subBullet);
          const startedAsSubBullet = Boolean(subBullet);
          let currentItemHasArrow =
            /[→➔➜↳]/.test(line.text) || Boolean(subBullet);
          const itemBaseX = line.xStart;
          let j = i + 1;
          while (j < lines.length) {
            const next = lines[j];
            const prev = lines[j - 1];
            const yGap = prev.y - next.y;
            if (isPlaceholderImageLine(next)) break;
            // Keep arrow line-height tolerance sticky for the entire multi-line arrow item
            const hasArrow =
              currentItemHasArrow || /[→➔➜↳]/.test(next.text);
            const effectiveWrapLimit = hasArrow
              ? Math.max(wrapGapLimit, bodyFontSize * 2.05)
              : wrapGapLimit;
            if (yGap > bodyFontSize * 2.6) break;
            if (isTableCandidateRow(next) || isTrueFencedCodeStart(lines, j)) {
              break;
            }
            if (getHeadingLevel(next, bodyFontSize)) break;

            const nextExplicitBullet = extractBulletText(next.richText);
            if (nextExplicitBullet) {
              items.push(nextExplicitBullet);
              lastWasSubBullet = false;
              currentItemHasArrow = /[→➔➜↳]/.test(next.text);
              j += 1;
              continue;
            }

            const nextSubBullet = extractSubBulletText(next.richText);
            if (nextSubBullet) {
              // Keep sibling "→" items flat when no parent "●" preceded them; nest otherwise!
              if (startedAsSubBullet) {
                items.push(nextSubBullet);
                lastWasSubBullet = false;
              } else {
                items.push(`  - ${nextSubBullet}`);
                lastWasSubBullet = true;
              }
              currentItemHasArrow = true;
              j += 1;
              continue;
            }

            if (
              isLikelyUnmarkedBulletLine(next, bodyLeftMargin, bodyFontSize) ||
              (unmarkedBullet &&
                yGap > wrapGapLimit * 0.96 &&
                next.startsWithBoldLabel &&
                Math.abs(next.xStart - itemBaseX) <= 8)
            ) {
              items.push(next.richText.trim());
              lastWasSubBullet = false;
              currentItemHasArrow = /[→➔➜↳]/.test(next.text);
              j += 1;
              continue;
            }

            // Continuation line belonging to the current bullet/sub-bullet item
            if (
              yGap <= effectiveWrapLimit &&
              next.xStart >= itemBaseX - 6 &&
              !ORDERED_REGEX.test(next.text) &&
              !(INLINE_LABEL_REGEX.test(next.text.trim()) && yGap > normalLineGap * 1.15)
            ) {
              if (lastWasSubBullet && items[items.length - 1].startsWith("  - ")) {
                items[items.length - 1] = `  - ${joinWrappedText(
                  items[items.length - 1].slice(4),
                  next.richText.trim()
                )}`;
              } else {
                items[items.length - 1] = joinWrappedText(
                  items[items.length - 1],
                  next.richText.trim()
                );
              }
              j += 1;
              continue;
            }
            break;
          }

          blocks.push({ kind: "ul", items });
          i = j;
          continue;
        }

        // 5. Ordered list (preserve starting number so "6. Section" never silently resets to "1.")
        const orderedMatch = line.richText.match(ORDERED_REGEX);
        if (orderedMatch) {
          const startNum = Number.parseInt(orderedMatch[1], 10) || 1;
          const items: string[] = [orderedMatch[2].trim()];
          let currentItemHasArrow = /[→➔➜↳]/.test(line.text);
          let j = i + 1;
          while (j < lines.length) {
            const next = lines[j];
            const prev = lines[j - 1];
            const yGap = prev.y - next.y;
            if (isPlaceholderImageLine(next)) break;
            const hasArrow =
              currentItemHasArrow || /[→➔➜↳]/.test(next.text);
            const effectiveWrapLimit = hasArrow
              ? Math.max(wrapGapLimit, bodyFontSize * 2.05)
              : wrapGapLimit;
            if (yGap > bodyFontSize * 2.6) break;
            if (isTableCandidateRow(next) || isTrueFencedCodeStart(lines, j)) {
              break;
            }
            if (getHeadingLevel(next, bodyFontSize)) break;

            const nextOrdered = next.richText.match(ORDERED_REGEX);
            if (nextOrdered) {
              items.push(nextOrdered[2].trim());
              currentItemHasArrow = /[→➔➜↳]/.test(next.text);
              j += 1;
              continue;
            }

            if (
              yGap <= effectiveWrapLimit &&
              next.xStart >= line.xStart - 2 &&
              !extractBulletText(next.text) &&
              !extractSubBulletText(next.text)
            ) {
              items[items.length - 1] = joinWrappedText(
                items[items.length - 1],
                next.richText.trim()
              );
              currentItemHasArrow = hasArrow;
              j += 1;
              continue;
            }
            break;
          }

          blocks.push({ kind: "ol", startNum, items });
          i = j;
          continue;
        }

        // 6. Inline labeled metadata/note line (e.g. "Note: ...", "Catatan: ...")
        if (
          INLINE_LABEL_REGEX.test(line.text.trim()) &&
          line.text.length <= 180
        ) {
          let labelText = formatInlineLabelLine(line.richText, line.text);
          let j = i + 1;
          while (j < lines.length) {
            const next = lines[j];
            const yGap = lines[j - 1].y - next.y;
            if (yGap > wrapGapLimit) break;
            if (isTableCandidateRow(next) || isTrueFencedCodeStart(lines, j)) {
              break;
            }
            if (
              getHeadingLevel(next, bodyFontSize) ||
              extractBulletText(next.text) ||
              ORDERED_REGEX.test(next.text) ||
              INLINE_LABEL_REGEX.test(next.text.trim())
            ) {
              break;
            }
            labelText = joinWrappedText(labelText, next.richText);
            j += 1;
          }
          blocks.push({ kind: "paragraph", text: labelText });
          i = j;
          continue;
        }

        // 6.5. Single-cell table group banner (e.g. "Login Portal", "Approval", "Dashboard Monitoring", "Request Stock")
        // sitting directly above a multi-column table row!
        const upcomingAfterBanner = lines[i + 1];
        if (
          line.cells.length === 1 &&
          line.text.length <= 50 &&
          !/[.!?,:;]$/.test(line.text) &&
          line.text.split(/\s+/).length <= 6 &&
          Boolean(upcomingAfterBanner) &&
          isTableCandidateRow(upcomingAfterBanner) &&
          line.y - upcomingAfterBanner.y <= bodyFontSize * 3.0
        ) {
          blocks.push({ kind: "heading", level: 4, text: line.text.trim() });
          i += 1;
          continue;
        }

        // 7. Regular paragraph (respects calibrated normalLineGap so separate items never smash together!)
        let paragraph = line.richText.trim();
        let j = i + 1;
        while (j < lines.length) {
          const next = lines[j];
          const prev = lines[j - 1];
          const yGap = prev.y - next.y;
          if (isPlaceholderImageLine(next)) break;
          const hasArrow = /[→➔➜↳]/.test(prev.text) || /[→➔➜↳]/.test(next.text);
          const effectiveWrapLimit = hasArrow
            ? Math.max(wrapGapLimit, bodyFontSize * 2.0)
            : wrapGapLimit;
          if (yGap > effectiveWrapLimit) break;
          if (isTableCandidateRow(next) || isTrueFencedCodeStart(lines, j)) {
            break;
          }
          if (getHeadingLevel(next, bodyFontSize)) break;
          if (
            extractBulletText(next.text) ||
            extractSubBulletText(next.text) ||
            ORDERED_REGEX.test(next.text)
          ) {
            break;
          }
          if (
            INLINE_LABEL_REGEX.test(next.text.trim()) ||
            isLikelyUnmarkedBulletLine(next, bodyLeftMargin, bodyFontSize)
          ) {
            break;
          }
          if (/[.!?]$/.test(prev.text) && next.fontSize > prev.fontSize + 0.5) {
            break;
          }
          paragraph = joinWrappedText(paragraph, next.richText.trim());
          j += 1;
        }

        blocks.push({ kind: "paragraph", text: paragraph });
        i = j;
      }
    }

    const totalExtractedChars = allLines.reduce(
      (sum, l) => sum + l.text.trim().length,
      0
    );
    const isLikelyScanned =
      analyzedPageCount > 0 && totalExtractedChars / analyzedPageCount < 40;

    if (isLikelyScanned) {
      warnings.push(
        "PDF ini tampak berisi gambar/scan karena teks yang bisa diekstrak sangat sedikit. OCR belum aktif pada engine tahap ini."
      );
    }
    if (strippedWatermarkSpans > 0) {
      warnings.push(
        `${strippedWatermarkSpans} teks watermark miring/diagonal dilewati otomatis.`
      );
    }
    if (strippedHeaderFooterLines > 0) {
      warnings.push(
        `${strippedHeaderFooterLines} baris header/footer, label Confidential, atau nomor halaman dibersihkan.`
      );
    }
    if (strippedTocLines > 0) {
      warnings.push(
        `${strippedTocLines} baris daftar isi (TOC dotted leaders) dibersihkan.`
      );
    }
    if (mergedTableLines > 0) {
      warnings.push(
        `${mergedTableLines} baris lanjutan di dalam sel tabel digabung rapi ke baris induknya.`
      );
    }
    const imagePlaceholderCount = blocks.filter((b) => b.kind === "image").length;
    if (imagePlaceholderCount > 0) {
      warnings.push(
        `${imagePlaceholderCount} gambar/mockup UI terdeteksi dan ditandai sebagai placeholder di Markdown.`
      );
    }

    const title =
      detectedTitle || metadata.pdfTitle || cleanBase.replace(/[_-]+/g, " ");

    const mergedBlocks = mergeCrossPageTables(blocks);
    const hasTopH1 = mergedBlocks.some(
      (b) => b.kind === "heading" && b.level === 1
    );
    const canonicalBlocks: DocBlock[] = hasTopH1
      ? normalizeHeadingHierarchy(mergedBlocks)
      : normalizeHeadingHierarchy([
          { kind: "heading", level: 1, text: title },
          ...mergedBlocks,
        ]);

    const {
      bodyMarkdown,
      headingCount,
      tableCount,
      codeBlockCount,
      listItemCount,
    } = serializeBlocks(
      canonicalBlocks.length > 0
        ? canonicalBlocks
        : [
            { kind: "heading", level: 1, text: title },
            {
              kind: "paragraph",
              text: "_(Tidak ada teks yang dapat diekstrak dari PDF ini.)_",
            },
          ]
    );

    const todayIso = new Date().toISOString().slice(0, 10);
    const frontmatter = includeFrontmatter
      ? [
          "---",
          `title: ${yamlQuote(title)}`,
          `doc_type: ${options.docType ?? "FD"}`,
          `version: ${yamlQuote(versionLabel)}`,
          `source_pdf: ${yamlQuote(sourcePdf)}`,
          `pages: ${analyzedPageCount}`,
          ...(metadata.pdfAuthor
            ? [`author: ${yamlQuote(metadata.pdfAuthor)}`]
            : []),
          `generated_at: ${yamlQuote(todayIso)}`,
          "status: draft",
          "---",
          "",
          "",
        ].join("\n")
      : "";

    const markdown = `${frontmatter}${bodyMarkdown}\n`;

    const wordCount = bodyMarkdown
      .replace(/```[\s\S]*?```/g, (m) => m.replace(/```/g, " "))
      .trim()
      .split(/\s+/)
      .filter(Boolean).length;

    return {
      sourcePdf,
      filename,
      title,
      markdown,
      stats: {
        pageCount: analyzedPageCount,
        wordCount,
        charCount: markdown.length,
        headingCount,
        tableCount,
        codeBlockCount,
        listItemCount,
        strippedHeaderFooterLines,
        strippedWatermarkSpans,
        strippedTocLines,
        mergedTableLines,
        durationMs: Date.now() - startedAt,
        isLikelyScanned,
      },
      warnings,
      metadata,
    };
  } finally {
    await loadingTask.destroy();
  }
}
