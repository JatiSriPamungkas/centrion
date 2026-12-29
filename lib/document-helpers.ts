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
  previousDocumentId?: string | null;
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
    previousDocumentId: doc.previousDocumentId ?? null,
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

export interface LineageNodeInput<T> {
  id: string;
  previousDocumentId: string | null;
  node: T;
}

/**
 * Group documents into horizontal rows by parent lineage depth (`previousDocumentId`).
 * Documents sharing the same depth (e.g. parallel projects branching off the same parent,
 * or multiple root baselines with no parent) appear side-by-side on the same row.
 * Cycle-safe: unreachable nodes are appended at the final row so nothing is dropped.
 */
export function buildVersionTimelineRows<T>(
  items: LineageNodeInput<T>[]
): T[][] {
  if (items.length === 0) return [];

  const orderIndex = new Map<string, number>();
  const itemById = new Map<string, LineageNodeInput<T>>();
  for (let i = 0; i < items.length; i += 1) {
    orderIndex.set(items[i].id, i);
    itemById.set(items[i].id, items[i]);
  }

  const childrenByParent = new Map<string, string[]>();
  const roots: string[] = [];

  for (const item of items) {
    const parentId = item.previousDocumentId;
    if (parentId && itemById.has(parentId) && parentId !== item.id) {
      const list = childrenByParent.get(parentId) ?? [];
      list.push(item.id);
      childrenByParent.set(parentId, list);
    } else {
      roots.push(item.id);
    }
  }

  const depthById = new Map<string, number>();
  const queue: string[] = [];

  for (const rootId of roots) {
    if (!depthById.has(rootId)) {
      depthById.set(rootId, 0);
      queue.push(rootId);
    }
  }

  let head = 0;
  while (head < queue.length) {
    const currentId = queue[head++];
    const nextDepth = (depthById.get(currentId) ?? 0) + 1;
    const children = childrenByParent.get(currentId) ?? [];
    for (const childId of children) {
      if (!depthById.has(childId)) {
        depthById.set(childId, nextDepth);
        queue.push(childId);
      }
    }
  }

  let maxDepth = -1;
  for (const d of depthById.values()) {
    if (d > maxDepth) maxDepth = d;
  }

  for (const item of items) {
    if (!depthById.has(item.id)) {
      depthById.set(item.id, maxDepth + 1);
    }
  }

  const buckets = new Map<number, LineageNodeInput<T>[]>();
  for (const item of items) {
    const depth = depthById.get(item.id) ?? 0;
    const list = buckets.get(depth) ?? [];
    list.push(item);
    buckets.set(depth, list);
  }

  const sortedDepths = [...buckets.keys()].sort((a, b) => a - b);
  return sortedDepths.map((depth) => {
    const rowItems = buckets.get(depth) ?? [];
    rowItems.sort(
      (a, b) => (orderIndex.get(a.id) ?? 0) - (orderIndex.get(b.id) ?? 0)
    );
    return rowItems.map((entry) => entry.node);
  });
}

/**
 * Collect all descendant IDs of a document (used to prevent selecting a child as parent).
 */
export function getDescendantDocumentIds(
  docs: Pick<DocumentItem, "id" | "previousDocumentId">[],
  rootId: string
): Set<string> {
  const childrenByParent = new Map<string, string[]>();
  for (const doc of docs) {
    if (!doc.previousDocumentId) continue;
    const list = childrenByParent.get(doc.previousDocumentId) ?? [];
    list.push(doc.id);
    childrenByParent.set(doc.previousDocumentId, list);
  }

  const descendants = new Set<string>();
  const stack = [...(childrenByParent.get(rootId) ?? [])];
  while (stack.length > 0) {
    const current = stack.pop()!;
    if (descendants.has(current) || current === rootId) continue;
    descendants.add(current);
    const children = childrenByParent.get(current);
    if (children) {
      stack.push(...children);
    }
  }
  return descendants;
}
