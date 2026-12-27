import * as React from "react";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface MarkdownPreviewProps {
  markdown: string;
  kind?: string;
  versionLabel: string;
  dateLabel: string;
  sourcePdf: string;
}

type UlEntry = { text: string; children: string[] };

type Block =
  | { type: "h1"; text: string }
  | { type: "h2"; text: string }
  | { type: "h3"; text: string }
  | { type: "h4"; text: string }
  | { type: "ul"; items: UlEntry[] }
  | { type: "ol"; items: string[] }
  | { type: "code"; lang: string; code: string }
  | { type: "blockquote"; lines: string[] }
  | { type: "table"; headers: string[]; rows: string[][] }
  | { type: "hr" }
  | { type: "p"; text: string };

function stripYamlFrontmatter(markdown: string): {
  body: string;
  meta: Record<string, string>;
} {
  const normalized = markdown.replace(/\r\n/g, "\n");
  if (!normalized.startsWith("---\n")) {
    return { body: normalized, meta: {} };
  }
  const endIdx = normalized.indexOf("\n---\n", 4);
  if (endIdx === -1) {
    return { body: normalized, meta: {} };
  }

  const rawHeader = normalized.slice(4, endIdx);
  const meta: Record<string, string> = {};
  for (const line of rawHeader.split("\n")) {
    const colon = line.indexOf(":");
    if (colon <= 0) continue;
    const key = line.slice(0, colon).trim();
    const val = line
      .slice(colon + 1)
      .trim()
      .replace(/^["']|["']$/g, "");
    if (key) meta[key] = val;
  }

  return {
    body: normalized.slice(endIdx + 5).trimStart(),
    meta,
  };
}

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const nodes: React.ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }
    const token = match[0];
    if (token.startsWith("**") && token.endsWith("**")) {
      nodes.push(
        <strong key={key} className="font-semibold text-centrion-deep">
          {token.slice(2, -2)}
        </strong>
      );
    } else if (token.startsWith("`") && token.endsWith("`")) {
      nodes.push(
        <code
          key={key}
          className="rounded-[4px] bg-[#eff6ff] px-1.5 py-0.5 text-[0.92em] font-medium text-centrion-primary"
        >
          {token.slice(1, -1)}
        </code>
      );
    }
    key += 1;
    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }
  return nodes;
}

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split(/(?<!\\)\|/)
    .map((cell) => cell.replace(/\\\|/g, "|").trim());
}

function isSeparatorLine(line: string): boolean {
  return /^\|?[\s:-]+\|[\s|:-]+\|?$/.test(line.trim());
}

function parseMarkdownBlocks(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n/g, "\n").split("\n");
  const blocks: Block[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const line = raw.trim();

    if (!line) {
      i += 1;
      continue;
    }

    if (/^[-*_]{3,}$/.test(line)) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }

    if (line.startsWith("# ")) {
      blocks.push({ type: "h1", text: line.slice(2).trim() });
      i += 1;
      continue;
    }

    if (line.startsWith("## ")) {
      blocks.push({ type: "h2", text: line.slice(3).trim() });
      i += 1;
      continue;
    }

    if (line.startsWith("### ")) {
      blocks.push({ type: "h3", text: line.slice(4).trim() });
      i += 1;
      continue;
    }

    if (line.startsWith("#### ")) {
      blocks.push({ type: "h4", text: line.slice(5).trim() });
      i += 1;
      continue;
    }

    if (line.startsWith("```")) {
      const lang = line.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length && lines[i].trim().startsWith("```")) {
        i += 1;
      }
      blocks.push({ type: "code", lang, code: codeLines.join("\n") });
      continue;
    }

    if (line.startsWith("> ")) {
      const qLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith("> ")) {
        qLines.push(lines[i].trim().slice(2).trim());
        i += 1;
      }
      blocks.push({ type: "blockquote", lines: qLines });
      continue;
    }

    if (line.startsWith("- ") || line.startsWith("* ")) {
      const items: UlEntry[] = [];
      while (i < lines.length) {
        const curRaw = lines[i];
        const curTrim = curRaw.trim();
        if (/^\s{2,}[-*]\s+/.test(curRaw)) {
          const childText = curTrim.slice(2).trim();
          if (items.length === 0) {
            items.push({ text: childText, children: [] });
          } else {
            items[items.length - 1].children.push(childText);
          }
          i += 1;
          continue;
        }
        if (curTrim.startsWith("- ") || curTrim.startsWith("* ")) {
          items.push({ text: curTrim.slice(2).trim(), children: [] });
          i += 1;
          continue;
        }
        break;
      }
      blocks.push({ type: "ul", items });
      continue;
    }

    if (/^\d{1,3}[.)]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d{1,3}[.)]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d{1,3}[.)]\s+/, "").trim());
        i += 1;
      }
      blocks.push({ type: "ol", items });
      continue;
    }

    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      isSeparatorLine(lines[i + 1])
    ) {
      const headers = parseTableRow(line);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes("|")) {
        rows.push(parseTableRow(lines[i]));
        i += 1;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    const paragraphLines: string[] = [line];
    i += 1;
    while (i < lines.length) {
      const next = lines[i].trim();
      if (
        !next ||
        next.startsWith("#") ||
        next.startsWith("```") ||
        next.startsWith("> ") ||
        next.startsWith("- ") ||
        next.startsWith("* ") ||
        /^[-*_]{3,}$/.test(next) ||
        /^\d{1,3}[.)]\s+/.test(next) ||
        (next.includes("|") &&
          i + 1 < lines.length &&
          isSeparatorLine(lines[i + 1]))
      ) {
        break;
      }
      paragraphLines.push(next);
      i += 1;
    }
    blocks.push({ type: "p", text: paragraphLines.join(" ") });
  }

  return blocks;
}

export function MarkdownPreview({
  markdown,
  kind,
  versionLabel,
  dateLabel,
  sourcePdf,
}: MarkdownPreviewProps) {
  const { body, meta } = stripYamlFrontmatter(markdown);
  const blocks = parseMarkdownBlocks(body);
  const firstH1Index = blocks.findIndex((block) => block.type === "h1");

  const displayVersion = versionLabel || meta.version;
  const displaySource = meta.source_pdf || sourcePdf;
  const displayType = kind || meta.doc_type;

  return (
    <article className="space-y-5 px-6 py-6 sm:px-7">
      {blocks.map((block, index) => {
        if (block.type === "h1") {
          const showMeta = index === firstH1Index;
          return (
            <div key={index} className="space-y-4">
              <h2 className="font-heading text-[26px] leading-snug font-bold text-centrion-primary sm:text-[29px]">
                {block.text}
              </h2>
              {showMeta ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-[13.5px] text-[#475569]">
                    {displayType ? (
                      <>
                        <span className="rounded-[5px] border border-centrion-sky/60 bg-[#eff6ff] px-2 py-0.5 text-[11.5px] font-semibold text-centrion-primary">
                          {displayType}
                        </span>
                        <span className="text-slate-300">|</span>
                      </>
                    ) : null}
                    <span>
                      Versi:{" "}
                      <strong className="font-semibold text-[#1e293b]">
                        {displayVersion}
                      </strong>
                    </span>
                    <span className="text-slate-300">|</span>
                    <span>Tanggal: {dateLabel}</span>
                    {meta.author ? (
                      <>
                        <span className="text-slate-300">|</span>
                        <span>Author: {meta.author}</span>
                      </>
                    ) : null}
                    <span className="text-slate-300">|</span>
                    <span className="flex items-center gap-1.5">
                      <span>Sumber PDF:</span>
                      <span className="rounded-[6px] border border-centrion-sky/70 bg-[#eff6ff] px-2.5 py-0.5 font-sans text-[12px] font-semibold text-centrion-primary">
                        {displaySource}
                      </span>
                    </span>
                  </div>
                  <hr className="border-centrion-line" />
                </div>
              ) : null}
            </div>
          );
        }

        if (block.type === "h2") {
          return (
            <h3
              key={index}
              className="pt-2 font-heading text-[19px] font-bold text-centrion-primary"
            >
              {block.text}
            </h3>
          );
        }

        if (block.type === "h3") {
          return (
            <h4
              key={index}
              className="font-heading text-[15.5px] font-bold text-centrion-deep"
            >
              {block.text}
            </h4>
          );
        }

        if (block.type === "h4") {
          return (
            <h5
              key={index}
              className="font-heading text-[14.5px] font-semibold text-centrion-primary"
            >
              {block.text}
            </h5>
          );
        }

        if (block.type === "hr") {
          return <hr key={index} className="border-centrion-line" />;
        }

        if (block.type === "p") {
          return (
            <p
              key={index}
              className="text-[15.5px] leading-[1.7] text-[#334155]"
            >
              {renderInlineMarkdown(block.text)}
            </p>
          );
        }

        if (block.type === "blockquote") {
          return (
            <blockquote
              key={index}
              className="rounded-r-[8px] border-l-[3px] border-centrion-sky bg-[#f8fbff] px-4 py-2.5 text-[14px] leading-relaxed text-[#334155]"
            >
              {block.lines.map((qLine, qIdx) => (
                <p key={qIdx}>{renderInlineMarkdown(qLine)}</p>
              ))}
            </blockquote>
          );
        }

        if (block.type === "ul") {
          return (
            <ul
              key={index}
              className="list-disc space-y-2.5 pl-6 text-[15.5px] leading-[1.68] text-[#334155] marker:text-centrion-primary"
            >
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx} className="pl-1">
                  {renderInlineMarkdown(item.text)}
                  {item.children.length > 0 ? (
                    <ul className="mt-2 list-[circle] space-y-1.5 pl-5 text-[15px] marker:text-centrion-primary/70">
                      {item.children.map((child, cIdx) => (
                        <li key={cIdx} className="pl-0.5">
                          {renderInlineMarkdown(child)}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              ))}
            </ul>
          );
        }

        if (block.type === "ol") {
          return (
            <ol
              key={index}
              className="list-decimal space-y-2.5 pl-6 text-[15.5px] leading-[1.68] text-[#334155] marker:font-semibold marker:text-centrion-primary"
            >
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx} className="pl-1">
                  {renderInlineMarkdown(item)}
                </li>
              ))}
            </ol>
          );
        }

        if (block.type === "code") {
          return (
            <div
              key={index}
              className="overflow-hidden rounded-[8px] border border-centrion-line bg-centrion-deep text-white"
            >
              {block.lang ? (
                <div className="border-b border-white/10 px-4 py-1.5 text-[11px] font-semibold uppercase tracking-wide text-white/65">
                  {block.lang}
                </div>
              ) : null}
              <pre className="overflow-x-auto px-4 py-3.5 text-[13.5px] leading-relaxed text-slate-100">
                <code className="whitespace-pre">{block.code}</code>
              </pre>
            </div>
          );
        }

        return (
          <div
            key={index}
            className="overflow-hidden rounded-[8px] border border-centrion-line bg-white"
          >
            <Table>
              <TableHeader className="bg-[#f8f9ff]">
                <TableRow className="border-centrion-line hover:bg-[#f8f9ff]">
                  {block.headers.map((header, hIdx) => (
                    <TableHead
                      key={hIdx}
                      className="h-11 px-4 text-[13.5px] font-bold text-centrion-primary first:w-[210px]"
                    >
                      {renderInlineMarkdown(header)}
                    </TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {block.rows.map((row, rIdx) => (
                  <TableRow key={rIdx} className="border-centrion-line">
                    {row.map((cell, cIdx) => (
                      <TableCell
                        key={cIdx}
                        className={
                          cIdx === 0
                            ? "px-4 py-3 align-top text-[14.5px] font-medium text-[#1e293b]"
                            : "whitespace-normal px-4 py-3 align-top text-[14.5px] text-[#334155]"
                        }
                      >
                        {cell.split(/<br\s*\/?>/i).map((segment, segIdx, arr) => (
                          <React.Fragment key={segIdx}>
                            {renderInlineMarkdown(segment.trim())}
                            {segIdx < arr.length - 1 ? <br /> : null}
                          </React.Fragment>
                        ))}
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        );
      })}
    </article>
  );
}
