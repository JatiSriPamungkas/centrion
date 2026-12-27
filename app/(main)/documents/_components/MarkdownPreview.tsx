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
  versionLabel: string;
  dateLabel: string;
  sourcePdf: string;
}

type Block =
  | { type: "h1"; text: string }
  | { type: "h2"; text: string }
  | { type: "h3"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "table"; headers: string[]; rows: string[][] }
  | { type: "p"; text: string };

function parseTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map((cell) => cell.trim());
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

    if (line.startsWith("- ") || line.startsWith("* ")) {
      const items: string[] = [];
      while (
        i < lines.length &&
        (lines[i].trim().startsWith("- ") || lines[i].trim().startsWith("* "))
      ) {
        items.push(lines[i].trim().slice(2).trim());
        i += 1;
      }
      blocks.push({ type: "ul", items });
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
        next.startsWith("- ") ||
        next.startsWith("* ") ||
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
  versionLabel,
  dateLabel,
  sourcePdf,
}: MarkdownPreviewProps) {
  const blocks = parseMarkdownBlocks(markdown);
  const firstH1Index = blocks.findIndex((block) => block.type === "h1");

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
                    <span>
                      Versi:{" "}
                      <strong className="font-semibold text-[#1e293b]">
                        {versionLabel}
                      </strong>
                    </span>
                    <span className="text-slate-300">|</span>
                    <span>Tanggal: {dateLabel}</span>
                    <span className="text-slate-300">|</span>
                    <span className="flex items-center gap-1.5">
                      <span>Sumber PDF:</span>
                      <span className="rounded-[6px] border border-centrion-sky/70 bg-[#eff6ff] px-2.5 py-0.5 font-sans text-[12px] font-semibold text-centrion-primary">
                        {sourcePdf}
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
              className="font-heading text-[15px] font-bold text-centrion-deep"
            >
              {block.text}
            </h4>
          );
        }

        if (block.type === "p") {
          return (
            <p
              key={index}
              className="text-[15.5px] leading-[1.7] text-[#334155]"
            >
              {block.text}
            </p>
          );
        }

        if (block.type === "ul") {
          return (
            <ul
              key={index}
              className="list-disc space-y-2 pl-5 text-[15.5px] leading-relaxed text-[#334155]"
            >
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx}>{item}</li>
              ))}
            </ul>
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
                      {header}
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
                            ? "px-4 py-3 text-[14.5px] font-medium text-[#1e293b]"
                            : "whitespace-normal px-4 py-3 text-[14.5px] text-[#334155]"
                        }
                      >
                        {cell}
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
