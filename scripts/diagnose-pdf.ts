/**
 * Local-only redacted PDF structural diagnostic tool.
 * Analyzes pages 1..20 by default (configurable via --range, --pages, or --fraction),
 * masking all letters and digits (A-Z -> X, a-z -> x, 0-9 -> 9) so zero confidential text
 * is ever printed or written to the report.
 *
 * Usage:
 *   npx tsx scripts/diagnose-pdf.ts "C:\path\to\file.pdf" --out diag.txt
 *   npx tsx scripts/diagnose-pdf.ts "C:\path\to\file.pdf" --range 15-20 --out diag_15_20.txt
 *   npx tsx scripts/diagnose-pdf.ts "C:\path\to\file.pdf" --pages 20 --detail 15-20 --out diag.txt
 *   npx tsx scripts/diagnose-pdf.ts "C:\path\to\file.pdf" --fraction 0.33
 */

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { convertPdfToMarkdown } from "../lib/pdf-to-markdown";

interface CliArgs {
  filePath: string;
  outPath?: string;
  startPage?: number;
  maxPages?: number;
  detailStart?: number;
  detailEnd?: number;
  fraction?: number;
  maxLinesPerPage: number;
  maxMdLines: number;
}

function parseRange(raw: string): [number, number] | null {
  const m = raw.trim().match(/^(\d+)\s*-\s*(\d+)$/);
  if (!m) return null;
  const a = Number.parseInt(m[1], 10);
  const b = Number.parseInt(m[2], 10);
  if (a < 1 || b < a) return null;
  return [a, b];
}

function parseArgs(argv: string[]): CliArgs {
  let filePath = "";
  let outPath: string | undefined;
  let startPage: number | undefined;
  let maxPages: number | undefined;
  let detailStart: number | undefined;
  let detailEnd: number | undefined;
  let fraction: number | undefined;
  let maxLinesPerPage = 65;
  let maxMdLines = 260;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--out" && argv[i + 1]) {
      outPath = argv[i + 1];
      i += 1;
    } else if (arg === "--range" && argv[i + 1]) {
      const range = parseRange(argv[i + 1]);
      if (range) {
        startPage = range[0];
        maxPages = range[1];
      }
      i += 1;
    } else if (arg === "--detail" && argv[i + 1]) {
      const range = parseRange(argv[i + 1]);
      if (range) {
        detailStart = range[0];
        detailEnd = range[1];
      }
      i += 1;
    } else if (arg === "--pages" && argv[i + 1]) {
      const parsed = Number.parseInt(argv[i + 1], 10);
      if (!Number.isNaN(parsed) && parsed > 0) {
        maxPages = parsed;
      }
      i += 1;
    } else if (arg === "--fraction" && argv[i + 1]) {
      const parsed = Number.parseFloat(argv[i + 1]);
      if (!Number.isNaN(parsed) && parsed > 0 && parsed <= 1) {
        fraction = parsed;
      }
      i += 1;
    } else if (arg === "--max-lines" && argv[i + 1]) {
      const parsed = Number.parseInt(argv[i + 1], 10);
      if (!Number.isNaN(parsed) && parsed > 0) {
        maxLinesPerPage = parsed;
      }
      i += 1;
    } else if (arg === "--max-md-lines" && argv[i + 1]) {
      const parsed = Number.parseInt(argv[i + 1], 10);
      if (!Number.isNaN(parsed) && parsed > 0) {
        maxMdLines = parsed;
      }
      i += 1;
    } else if (!arg.startsWith("--") && !filePath) {
      filePath = arg;
    }
  }

  if (!filePath) {
    console.error(
      'Usage: npx tsx scripts/diagnose-pdf.ts "<path-to.pdf>" [--out diag.txt] [--pages 20] [--detail 15-20] [--range 15-20] [--fraction 0.33]'
    );
    process.exit(1);
  }

  return {
    filePath,
    outPath,
    startPage,
    maxPages,
    detailStart,
    detailEnd,
    fraction,
    maxLinesPerPage,
    maxMdLines,
  };
}

function maskText(input: string): string {
  return input
    .replace(/[A-Z]/g, "X")
    .replace(/[a-z]/g, "x")
    .replace(/[0-9]/g, "9")
    .replace(/[\u00C0-\u024F]/g, "x");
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

interface TextItemLike {
  str?: string;
  transform?: number[];
  width?: number;
  height?: number;
  fontName?: string;
}

interface StyleLike {
  fontFamily?: string;
}

interface ImageBox {
  w: number;
  h: number;
  y: number;
  x: number;
  kind: "large" | "small";
}

interface LineBucket {
  y: number;
  spans: {
    x: number;
    endX: number;
    fs: number;
    bold: boolean;
    italic: boolean;
    mono: boolean;
    str: string;
  }[];
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const resolvedPath = path.resolve(args.filePath);
  const rawBuffer = readFileSync(resolvedPath);
  const pdfBytesForDiag = Uint8Array.from(rawBuffer);
  const pdfBytesForConvert = Uint8Array.from(rawBuffer);

  const loadingTask = pdfjs.getDocument({
    data: pdfBytesForDiag,
    useSystemFonts: true,
    disableFontFace: true,
    verbosity: 0,
  });

  const pdfDoc = await loadingTask.promise;
  const totalPages = pdfDoc.numPages;
  const startPage = Math.min(totalPages, Math.max(1, args.startPage ?? 1));
  const endPage = Math.min(
    totalPages,
    args.maxPages ??
      (args.fraction
        ? Math.max(1, Math.ceil(totalPages * args.fraction))
        : 20)
  );
  // By default when analyzing up to 20 pages, show compact stats for pages 1..14
  // and full redacted line skeleton for pages 15..20 (override with --detail or --range).
  const detailStart = args.detailStart ?? (args.startPage ? startPage : endPage > 14 ? 15 : startPage);
  const detailEnd = args.detailEnd ?? endPage;
  const analyzedCount = Math.max(0, endPage - startPage + 1);

  const reportLines: string[] = [];
  const push = (line = "") => reportLines.push(line);

  push("=== CENTRION LOCAL REDACTED PDF DIAGNOSTIC ===");
  push("Privacy: ALL letters/digits masked (A-Z->X, a-z->x, 0-9->9). Filename omitted.");
  push(`File size: ${(rawBuffer.byteLength / 1024).toFixed(1)} KB`);
  push(`Total pages: ${totalPages}`);
  push(`Analyzed pages: ${startPage}..${endPage} (${analyzedCount} pages, ${((analyzedCount / totalPages) * 100).toFixed(1)}%)`);
  push(`Full line skeleton: pages ${detailStart}..${detailEnd} (earlier pages show summary stats only)`);
  push("");

  const fontStats = new Map<
    string,
    { family: string; bold: boolean; italic: boolean; mono: boolean; chars: number; sizes: Set<number> }
  >();
  const specialChars = new Map<string, number>();

  try {
    for (let pageNum = startPage; pageNum <= endPage; pageNum += 1) {
      const page = await pdfDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale: 1 });
      const textContent = await page.getTextContent();
      const opList = await page.getOperatorList();
      const styles = (textContent.styles ?? {}) as Record<string, StyleLike | undefined>;

      // Walk operator list for images, vector bullets, and horizontal/vertical rules
      const OPS = pdfjs.OPS;
      const fillOps = new Set<number>([
        OPS.fill,
        OPS.eoFill,
        OPS.fillStroke,
        OPS.eoFillStroke,
        OPS.closeFillStroke,
        OPS.closeEOFillStroke,
      ]);
      const strokeOps = new Set<number>([OPS.stroke, OPS.closeStroke, OPS.fillStroke, OPS.closeFillStroke]);
      const imageOps = new Set<number>([OPS.paintImageXObject, OPS.paintInlineImageXObject, OPS.paintImageMaskXObject]);

      const ctmStack: number[][] = [];
      let ctm = [1, 0, 0, 1, 0, 0];
      const images: ImageBox[] = [];
      let formXObjCount = 0;
      let vectorBulletDots = 0;
      let horizLines = 0;
      let vertLines = 0;

      for (let i = 0; i < opList.fnArray.length; i += 1) {
        const fn = opList.fnArray[i];
        const opArgs = opList.argsArray[i];

        if (fn === OPS.save) {
          ctmStack.push([...ctm]);
        } else if (fn === OPS.restore) {
          const prev = ctmStack.pop();
          if (prev) ctm = prev;
        } else if (fn === OPS.paintFormXObjectBegin) {
          formXObjCount += 1;
          ctmStack.push([...ctm]);
          if (Array.isArray(opArgs) && Array.isArray(opArgs[0]) && opArgs[0].length >= 6) {
            ctm = multiplyMatrix(ctm, opArgs[0] as number[]);
          }
        } else if (fn === OPS.paintFormXObjectEnd) {
          const prev = ctmStack.pop();
          if (prev) ctm = prev;
        } else if (fn === OPS.transform && Array.isArray(opArgs) && opArgs.length >= 6) {
          ctm = multiplyMatrix(ctm, opArgs as number[]);
        } else if (imageOps.has(fn)) {
          const [x1, y1] = applyMatrix(ctm, 0, 0);
          const [x2, y2] = applyMatrix(ctm, 1, 1);
          const w = Math.round(Math.abs(x2 - x1));
          const h = Math.round(Math.abs(y2 - y1));
          const isLarge =
            (w >= 60 && h >= 40) ||
            (w >= 150 && h >= 16) ||
            w * h >= 3600;
          images.push({
            w,
            h,
            x: Math.round(Math.min(x1, x2)),
            y: Math.round(Math.max(y1, y2)),
            kind: isLarge ? "large" : "small",
          });
        } else if (fn === OPS.constructPath && Array.isArray(opArgs) && opArgs.length >= 3) {
          const paintOp = opArgs[0] as number;
          const bbox = opArgs[2] as ArrayLike<number> | null;
          if (!bbox || bbox.length < 4) continue;
          const [x1, y1] = applyMatrix(ctm, bbox[0], bbox[1]);
          const [x2, y2] = applyMatrix(ctm, bbox[2], bbox[3]);
          const w = Math.abs(x2 - x1);
          const h = Math.abs(y2 - y1);

          if (fillOps.has(paintOp) && w >= 1.5 && w <= 7.5 && h >= 1.5 && h <= 7.5) {
            const aspect = Math.max(w, h) / Math.max(0.1, Math.min(w, h));
            if (aspect <= 1.8) vectorBulletDots += 1;
          }
          if (strokeOps.has(paintOp) || fillOps.has(paintOp)) {
            if (w >= 40 && h <= 2.5) horizLines += 1;
            if (h >= 20 && w <= 2.5) vertLines += 1;
          }
        }
      }

      // Extract & mask spans
      let rotatedSpans = 0;
      const lineBuckets: LineBucket[] = [];

      for (const raw of textContent.items as TextItemLike[]) {
        if (!raw || typeof raw.str !== "string" || !raw.transform) continue;
        const tr = raw.transform;
        const scale = Math.max(Math.abs(tr[0]), Math.abs(tr[3]), 0.001);
        const isRotated = Math.abs(tr[1]) > scale * 0.15 || Math.abs(tr[2]) > scale * 0.15;
        if (raw.str.trim().length > 0 && isRotated) {
          rotatedSpans += 1;
          continue;
        }
        if (raw.str.trim().length === 0) continue;

        const fontName = raw.fontName ?? "unknown";
        const family = styles[fontName]?.fontFamily ?? "";
        let bold = /bold|black|heavy|semibold|demi/i.test(family);
        let italic = /italic|oblique/i.test(family);
        const mono = /mono|courier|consolas|menlo|fira/i.test(family);

        if (fontName && page.commonObjs.has(fontName)) {
          try {
            const obj = page.commonObjs.get(fontName) as { bold?: boolean; italic?: boolean };
            if (typeof obj?.bold === "boolean") bold = bold || obj.bold;
            if (typeof obj?.italic === "boolean") italic = italic || obj.italic;
          } catch {
            // ignore
          }
        }

        const fs = round1(Math.max(Math.abs(tr[0]), Math.abs(tr[3]), raw.height ?? 0, 1));
        const nonWs = raw.str.replace(/\s+/g, "").length;
        const stat = fontStats.get(fontName) ?? {
          family,
          bold,
          italic,
          mono,
          chars: 0,
          sizes: new Set<number>(),
        };
        stat.chars += nonWs;
        stat.sizes.add(fs);
        fontStats.set(fontName, stat);

        for (const ch of raw.str) {
          const code = ch.codePointAt(0) ?? 0;
          if (code > 127 && !/[\u00C0-\u024F]/.test(ch)) {
            const key = `U+${code.toString(16).toUpperCase().padStart(4, "0")}`;
            specialChars.set(key, (specialChars.get(key) ?? 0) + 1);
          }
        }

        const x = tr[4];
        const y = tr[5];
        const w = raw.width && raw.width > 0 ? raw.width : raw.str.length * fs * 0.48;
        let bucket = lineBuckets.find((b) => Math.abs(b.y - y) <= Math.max(2.6, fs * 0.4));
        if (!bucket) {
          bucket = { y, spans: [] };
          lineBuckets.push(bucket);
        }
        bucket.spans.push({
          x,
          endX: x + w,
          fs,
          bold,
          italic,
          mono,
          str: maskText(raw.str),
        });
      }

      lineBuckets.sort((a, b) => b.y - a.y);

      const largeImgs = images.filter((im) => im.kind === "large");
      const smallImgs = images.filter((im) => im.kind === "small");
      push(
        `--- PAGE ${pageNum} (${Math.round(viewport.width)}x${Math.round(viewport.height)}pt) | lines=${lineBuckets.length} | rotated=${rotatedSpans} | largeImgs=${largeImgs.length} | smallImgs=${smallImgs.length} | formXObj=${formXObjCount} | vectorDots=${vectorBulletDots} | hRules=${horizLines} | vRules=${vertLines} ---`
      );
      if (largeImgs.length > 0) {
        push(
          `  IMAGES: ${largeImgs.map((im) => `${im.w}x${im.h}@(${im.x},${im.y})`).join(", ")}`
        );
      }
      if (smallImgs.length > 1 || (pageNum >= detailStart && pageNum <= detailEnd && smallImgs.length > 0)) {
        push(
          `  SMALL_IMAGES: ${smallImgs.map((im) => `${im.w}x${im.h}@(${im.x},${im.y})`).join(", ")}`
        );
      }

      // Deep operator & annotation forensics for detail pages (identifies non-draggable diagrams/images/stamps!)
      if (pageNum >= detailStart && pageNum <= detailEnd) {
        const opNameByCode = new Map<number, string>();
        for (const [k, v] of Object.entries(OPS)) {
          if (typeof v === "number") opNameByCode.set(v, k);
        }
        const opCounts = new Map<string, number>();
        for (const fn of opList.fnArray) {
          const name = opNameByCode.get(fn) ?? `OP_${fn}`;
          opCounts.set(name, (opCounts.get(name) ?? 0) + 1);
        }
        const topOps = Array.from(opCounts.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 25)
          .map(([k, v]) => `${k}:${v}`);
        push(`  TOP_OPS: ${topOps.join(", ")}`);

        // Track bounding box of large non-dot graphic paths (e.g. embedded vector diagram/flowchart)
        let pathCount = 0;
        let pathMinX = Number.POSITIVE_INFINITY;
        let pathMinY = Number.POSITIVE_INFINITY;
        let pathMaxX = Number.NEGATIVE_INFINITY;
        let pathMaxY = Number.NEGATIVE_INFINITY;
        let ctm2 = [1, 0, 0, 1, 0, 0];
        const stack2: number[][] = [];
        for (let i = 0; i < opList.fnArray.length; i += 1) {
          const fn = opList.fnArray[i];
          const opArgs = opList.argsArray[i];
          if (fn === OPS.save) stack2.push([...ctm2]);
          else if (fn === OPS.restore) ctm2 = stack2.pop() ?? [1, 0, 0, 1, 0, 0];
          else if (fn === OPS.paintFormXObjectBegin) {
            stack2.push([...ctm2]);
            if (Array.isArray(opArgs) && Array.isArray(opArgs[0]) && opArgs[0].length >= 6) {
              ctm2 = multiplyMatrix(ctm2, opArgs[0] as number[]);
            }
          } else if (fn === OPS.paintFormXObjectEnd) ctm2 = stack2.pop() ?? [1, 0, 0, 1, 0, 0];
          else if (fn === OPS.transform && Array.isArray(opArgs) && opArgs.length >= 6) {
            ctm2 = multiplyMatrix(ctm2, opArgs as number[]);
          } else if (fn === OPS.constructPath && Array.isArray(opArgs) && opArgs.length >= 3) {
            const bbox = opArgs[2] as ArrayLike<number> | null;
            if (!bbox || bbox.length < 4) continue;
            const [x1, y1] = applyMatrix(ctm2, bbox[0], bbox[1]);
            const [x2, y2] = applyMatrix(ctm2, bbox[2], bbox[3]);
            const bx1 = Math.min(x1, x2);
            const bx2 = Math.max(x1, x2);
            const by1 = Math.min(y1, y2);
            const by2 = Math.max(y1, y2);
            // Ignore full-page background/clip rectangles (> 90% of page)
            if (bx2 - bx1 > viewport.width * 0.9 && by2 - by1 > viewport.height * 0.9) continue;
            if (by2 < 700 && by1 > 60) {
              pathCount += 1;
              pathMinX = Math.min(pathMinX, bx1);
              pathMinY = Math.min(pathMinY, by1);
              pathMaxX = Math.max(pathMaxX, bx2);
              pathMaxY = Math.max(pathMaxY, by2);
            }
          }
        }
        if (pathCount > 0) {
          push(
            `  BODY_PATHS (y=60..700): count=${pathCount}, bbox=${Math.round(pathMaxX - pathMinX)}x${Math.round(pathMaxY - pathMinY)}@(${Math.round(pathMinX)},${Math.round(pathMinY)}..${Math.round(pathMaxY)})`
          );
        } else {
          push("  BODY_PATHS (y=60..700): none");
        }

        // Check annotations (stamps, widgets, images embedded inside /AP appearance streams)
        try {
          const annots = (await page.getAnnotations()) as {
            subtype?: string;
            rect?: number[];
            hasAppearance?: boolean;
          }[];
          if (annots.length > 0) {
            push(
              `  ANNOTATIONS (${annots.length}): ${annots
                .slice(0, 20)
                .map((a) => {
                  const r = a.rect
                    ? `${Math.round(Math.abs(a.rect[2] - a.rect[0]))}x${Math.round(Math.abs(a.rect[3] - a.rect[1]))}@(${Math.round(a.rect[0])},${Math.round(a.rect[3])})`
                    : "?";
                  return `${a.subtype ?? "?"}[${r},ap=${Boolean(a.hasAppearance)}]`;
                })
                .join(", ")}`
            );
          } else {
            push("  ANNOTATIONS: none");
          }
        } catch {
          push("  ANNOTATIONS: (error reading)");
        }
      }

      const showDetail = pageNum >= detailStart && pageNum <= detailEnd;
      if (showDetail) {
        const showLines = lineBuckets.slice(0, args.maxLinesPerPage);
        for (let li = 0; li < showLines.length; li += 1) {
          const b = showLines[li];
          b.spans.sort((a, c) => a.x - c.x);
          const fs = round1(b.spans[0].fs);
          const yGap = li > 0 ? round1(showLines[li - 1].y - b.y) : 0;
          const chunks: string[] = [];
          let cur = "";
          let curX = b.spans[0].x;
          let curFlags = "";

          for (let si = 0; si < b.spans.length; si += 1) {
            const sp = b.spans[si];
            const flags = `${sp.bold ? "B" : ""}${sp.italic ? "I" : ""}${sp.mono ? "M" : ""}`;
            if (si > 0) {
              const prev = b.spans[si - 1];
              const gap = sp.x - prev.endX;
              if (gap > Math.max(9.5, sp.fs * 1.05)) {
                chunks.push(`[x=${Math.round(curX)}${curFlags ? ` ${curFlags}` : ""}] ${cur.trim()}`);
                cur = sp.str;
                curX = sp.x;
                curFlags = flags;
                continue;
              }
              if (gap > Math.max(1.1, sp.fs * 0.15) && !cur.endsWith(" ") && !sp.str.startsWith(" ")) {
                cur += " ";
              }
            }
            cur += sp.str;
            if (!curFlags && flags) curFlags = flags;
          }
          chunks.push(`[x=${Math.round(curX)}${curFlags ? ` ${curFlags}` : ""}] ${cur.trim()}`);

          push(
            `  y=${String(Math.round(b.y)).padStart(3)} dy=${String(Math.round(yGap)).padStart(2)} fs=${String(fs).padStart(4)} | ${chunks.join("  ||  ")}`
          );
        }
        if (lineBuckets.length > args.maxLinesPerPage) {
          push(`  ... (${lineBuckets.length - args.maxLinesPerPage} more lines omitted)`);
        }
        push("");
      }
      page.cleanup();
    }

    push("=== FONT SUMMARY ===");
    for (const [name, st] of fontStats.entries()) {
      const sizes = Array.from(st.sizes).sort((a, b) => a - b).join(",");
      push(
        `  ${name}: family=${st.family || "(none)"} bold=${st.bold} italic=${st.italic} mono=${st.mono} chars=${st.chars} sizes=[${sizes}]`
      );
    }
    push("");

    if (specialChars.size > 0) {
      push("=== NON-ASCII / SPECIAL CODEPOINTS (top 30) ===");
      const top = Array.from(specialChars.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 30)
        .map(([k, v]) => `${k}:${v}`);
      push(`  ${top.join(", ")}`);
      push("");
    }

    // Run real converter on the focus slice (detailStart..detailEnd) so output stays compact and focused on real spec pages!
    const converted = await convertPdfToMarkdown(pdfBytesForConvert, {
      sourceFilename: "REDACTED.pdf",
      docType: "FD",
      versionLabel: "vX",
      startPage: detailStart,
      maxPages: detailEnd,
    });
    push(`=== ENGINE v2 STATS (PAGES ${detailStart}..${detailEnd}) ===`);
    push(JSON.stringify(converted.stats, null, 2));
    push("=== ENGINE v2 WARNINGS ===");
    push(JSON.stringify(converted.warnings, null, 2));
    push(`=== REDACTED MARKDOWN OUTPUT (pages ${detailStart}..${detailEnd}, first ${args.maxMdLines} lines) ===`);
    const mdLines = converted.markdown.split("\n");
    for (const ml of mdLines.slice(0, args.maxMdLines)) {
      push(maskText(ml));
    }
    if (mdLines.length > args.maxMdLines) {
      push(`... (${mdLines.length - args.maxMdLines} more markdown lines omitted)`);
    }
  } finally {
    await loadingTask.destroy();
  }

  const output = reportLines.join("\n");
  if (args.outPath) {
    const absOut = path.resolve(args.outPath);
    writeFileSync(absOut, output, "utf8");
    console.log(`Redacted diagnostic saved to: ${absOut} (${reportLines.length} lines)`);
    console.log(`Analyzed pages ${startPage}..${endPage} (full detail: ${detailStart}..${detailEnd}) of ${totalPages}. Zero real text written.`);
  } else {
    console.log(output);
  }
}

main().catch((err) => {
  console.error("Diagnostic failed:", err instanceof Error ? err.message : String(err));
  process.exit(1);
});
