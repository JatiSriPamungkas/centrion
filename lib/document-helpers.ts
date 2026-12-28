import type {
  DocumentItem,
  DocumentKind,
  DocumentRevisionMode,
} from "@/types/centrion";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string): boolean {
  return UUID_REGEX.test(value.trim());
}

export function formatDocumentDateId(date: Date): string {
  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "long",
    year: "numeric",
  });
}

export function mapDocumentRowToItem(doc: {
  id: string;
  filename: string;
  kind: DocumentKind;
  versionLabel: string;
  status: string;
  revisionMode?: DocumentRevisionMode;
  _count?: { ssotRevisions?: number };
  sourcePdfName: string | null;
  effectiveDate: Date | null;
  createdAt: Date;
  title: string;
  markdownContent: string;
}): DocumentItem {
  return {
    id: doc.id,
    filename: doc.filename,
    kind: doc.kind,
    versionLabel: doc.versionLabel,
    status: doc.status === "READY" ? "Ready" : "Draft",
    revisionMode: doc.revisionMode ?? "INCREMENTAL",
    mergedCount: doc._count?.ssotRevisions ?? 0,
    sourcePdf: doc.sourcePdfName ?? `${doc.filename}.pdf`,
    dateLabel: formatDocumentDateId(doc.effectiveDate ?? doc.createdAt),
    title: doc.title,
    markdown: doc.markdownContent,
  };
}

export function suggestNextVersionLabel(
  documents: Pick<DocumentItem, "kind" | "versionLabel">[],
  kind: DocumentKind
): string {
  let maxMajor = 0;
  let maxMinor = 0;
  let found = false;

  for (const doc of documents) {
    if (doc.kind !== kind) continue;
    const match = doc.versionLabel.trim().match(/^v?(\d+)(?:\.(\d+))?/i);
    if (!match) continue;
    const major = Number.parseInt(match[1], 10);
    const minor = Number.parseInt(match[2] ?? "0", 10);
    if (
      !found ||
      major > maxMajor ||
      (major === maxMajor && minor > maxMinor)
    ) {
      maxMajor = major;
      maxMinor = minor;
      found = true;
    }
  }

  if (!found) return "v1.0";
  return `v${maxMajor}.${maxMinor + 1}`;
}
