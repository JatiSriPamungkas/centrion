"use client";

import * as React from "react";
import {
  Archive,
  Copy,
  Download,
  FileText,
  Loader2,
  RotateCcw,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import type {
  DocumentKind,
  SsotBucket,
  SsotRequirementItem,
  SsotRevisionHistoryItem,
} from "@/types/centrion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  getRequirementHistoryAction,
  setRequirementStatusAction,
} from "../actions";

interface LivingCatalogPanelProps {
  projectCode: string;
  kind: DocumentKind;
  initialRequirements: SsotRequirementItem[];
  masterMarkdown: string;
  canApprove: boolean;
}

const KNOWN_TD_KEYS = new Set([
  "SERVICE",
  "METHOD",
  "ENDPOINT",
  "HOST DEV",
  "HOST PROD",
  "HOST UAT",
  "HOST STAGING",
  "TECHNICAL DESCRIPTION",
  "RELATED TABLE",
  "UI FLOW HIT API",
  "FIELD INPUT",
  "FIELD OUTPUT",
  "BODY",
  "RESPONSE",
  "HEADER",
  "HEADERS",
  "QUERY PARAM",
  "QUERY PARAMS",
]);

function parseStructuredKv(content: string): { key: string; value: string }[] | null {
  const lines = content.split("\n");
  const entries: { key: string; value: string }[] = [];
  let keyHits = 0;

  for (const raw of lines) {
    const idx = raw.indexOf(":");
    if (idx > 0) {
      const candidateKey = raw.slice(0, idx).trim().toUpperCase();
      if (KNOWN_TD_KEYS.has(candidateKey)) {
        entries.push({ key: candidateKey, value: raw.slice(idx + 1).trim() });
        keyHits += 1;
        continue;
      }
    }
    if (entries.length > 0 && raw.trim()) {
      entries[entries.length - 1].value += `\n${raw.trim()}`;
    }
  }

  return keyHits >= 2 ? entries : null;
}

function getMethodBadgeClass(method: string): string {
  switch (method.toUpperCase()) {
    case "GET":
      return "border-[#bbf7d0] bg-[#dcfce7] text-[#15803d]";
    case "POST":
      return "border-[#bfdbfe] bg-[#dbeafe] text-[#1d4ed8]";
    case "PUT":
    case "PATCH":
      return "border-[#fde68a] bg-[#fef3c7] text-[#b45309]";
    case "DELETE":
      return "border-[#fecaca] bg-[#fee2e2] text-[#b91c1c]";
    default:
      return "border-centrion-sky/60 bg-[#eff6ff] text-centrion-primary";
  }
}

function renderSourceRef(sourceRef: string) {
  const apiMatch = sourceRef.match(/^(GET|POST|PUT|PATCH|DELETE)\s+(\/.*)$/i);
  if (apiMatch) {
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <span
          className={cn(
            "inline-flex shrink-0 items-center rounded-[5px] border px-1.5 py-0.5 font-mono text-[10.5px] font-bold",
            getMethodBadgeClass(apiMatch[1])
          )}
        >
          {apiMatch[1].toUpperCase()}
        </span>
        <span className="font-mono text-[12.5px] font-semibold break-words text-centrion-deep">
          {apiMatch[2]}
        </span>
      </div>
    );
  }

  return (
    <p className="font-mono text-[13px] font-semibold break-words text-centrion-deep">
      {sourceRef}
    </p>
  );
}

function renderFormattedContent(
  content: string,
  onCopy?: (label: string, text: string) => void
) {
  const kv = parseStructuredKv(content);
  if (!kv) {
    return (
      <p className="whitespace-pre-wrap break-words text-[13.5px] leading-relaxed text-[#1e293b]">
        {content}
      </p>
    );
  }

  const codeKeys = new Set(["BODY", "RESPONSE"]);
  const metaRows = kv.filter((e) => !codeKeys.has(e.key));
  const payloadRows = kv.filter((e) => codeKeys.has(e.key));

  return (
    <div className="space-y-3">
      <div className="grid gap-2.5 sm:grid-cols-2">
        {metaRows.map((entry, idx) => (
          <div
            key={`${entry.key}-${idx}`}
            className={cn(
              "rounded-[8px] border border-centrion-line bg-white px-3 py-2",
              (entry.value.length > 60 ||
                entry.key === "ENDPOINT" ||
                entry.key === "TECHNICAL DESCRIPTION" ||
                entry.key === "UI FLOW HIT API") &&
                "sm:col-span-2"
            )}
          >
            <p className="text-[10.5px] font-bold tracking-wider text-[#64748b]">
              {entry.key}
            </p>
            <p
              className={cn(
                "mt-0.5 whitespace-pre-wrap break-words text-[13px] text-[#1e293b]",
                (entry.key === "ENDPOINT" ||
                  entry.key === "HOST DEV" ||
                  entry.key === "HOST PROD" ||
                  entry.key === "FIELD INPUT" ||
                  entry.key === "FIELD OUTPUT" ||
                  entry.key === "RELATED TABLE") &&
                  "font-mono text-[12.5px]"
              )}
            >
              {entry.value}
            </p>
          </div>
        ))}
      </div>

      {payloadRows.map((entry, idx) => {
        let displayText = entry.value;
        try {
          displayText = JSON.stringify(JSON.parse(entry.value), null, 2);
        } catch {
          // keep original text when payload is not strict JSON (e.g. multipart/form-data)
        }
        return (
          <div
            key={`${entry.key}-${idx}`}
            className="overflow-hidden rounded-[8px] border border-centrion-line bg-centrion-deep text-white"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-3.5 py-1.5">
              <span className="text-[11px] font-bold tracking-wider text-white/75">
                {entry.key}
              </span>
              {onCopy ? (
                <button
                  type="button"
                  onClick={() => onCopy(entry.key, displayText)}
                  className="inline-flex items-center gap-1 rounded-[4px] px-2 py-0.5 text-[11px] font-medium text-white/80 hover:bg-white/10 hover:text-white"
                >
                  <Copy className="size-3" />
                  <span>Copy</span>
                </button>
              ) : null}
            </div>
            <pre className="overflow-x-auto px-3.5 py-3 text-[12.5px] leading-relaxed text-slate-100">
              <code>{displayText}</code>
            </pre>
          </div>
        );
      })}
    </div>
  );
}

export function LivingCatalogPanel({
  projectCode,
  kind,
  initialRequirements,
  masterMarkdown,
  canApprove,
}: LivingCatalogPanelProps) {
  const [requirements, setRequirements] =
    React.useState<SsotRequirementItem[]>(initialRequirements);
  const [bucketFilter, setBucketFilter] = React.useState<"ALL" | SsotBucket>(
    "ALL"
  );
  const [query, setQuery] = React.useState("");
  const [visibleLimit, setVisibleLimit] = React.useState(100);
  const [detailOpen, setDetailOpen] = React.useState(false);
  const [detailTarget, setDetailTarget] =
    React.useState<SsotRequirementItem | null>(null);
  const [historyLoading, setHistoryLoading] = React.useState(false);
  const [historyItems, setHistoryItems] = React.useState<
    SsotRevisionHistoryItem[]
  >([]);
  const [togglingId, setTogglingId] = React.useState<string | null>(null);

  const activeCount = React.useMemo(
    () => requirements.filter((r) => r.status === "ACTIVE").length,
    [requirements]
  );
  const deprecatedCount = requirements.length - activeCount;

  const filtered = React.useMemo(() => {
    const q = query.trim().toLowerCase();
    return requirements.filter((req) => {
      if (bucketFilter !== "ALL" && req.bucket !== bucketFilter) return false;
      if (!q) return true;
      return (
        req.ssotCode.toLowerCase().includes(q) ||
        req.lastSourceRef.toLowerCase().includes(q) ||
        req.category.toLowerCase().includes(q) ||
        req.title.toLowerCase().includes(q) ||
        req.content.toLowerCase().includes(q)
      );
    });
  }, [requirements, bucketFilter, query]);

  const visibleRows = React.useMemo(
    () => filtered.slice(0, visibleLimit),
    [filtered, visibleLimit]
  );
  const remaining = Math.max(0, filtered.length - visibleRows.length);

  async function handleCopyText(label: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(`${label} disalin.`);
    } catch {
      toast.error("Gagal menyalin ke clipboard.");
    }
  }

  function handleDownloadMaster() {
    const filename = `Master_${projectCode}_${kind}_SSOT.md`;
    const blob = new Blob([masterMarkdown], {
      type: "text/markdown;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    toast.success(`Mengunduh ${filename}`);
  }

  async function handleOpenDetail(req: SsotRequirementItem) {
    setDetailTarget(req);
    setDetailOpen(true);
    setHistoryLoading(true);
    setHistoryItems([]);
    try {
      const res = await getRequirementHistoryAction({ requirementId: req.id });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setHistoryItems(res.history);
    } catch {
      toast.error("Gagal memuat riwayat revisi.");
    } finally {
      setHistoryLoading(false);
    }
  }

  async function handleToggleRequirementStatus(
    req: SsotRequirementItem,
    e: React.MouseEvent
  ) {
    e.stopPropagation();
    if (!canApprove || togglingId) return;
    const nextStatus = req.status === "ACTIVE" ? "DEPRECATED" : "ACTIVE";
    setTogglingId(req.id);
    try {
      const res = await setRequirementStatusAction({
        requirementId: req.id,
        status: nextStatus,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setRequirements((prev) =>
        prev.map((item) =>
          item.id === req.id ? { ...item, status: res.status } : item
        )
      );
      if (detailTarget?.id === req.id) {
        setDetailTarget({ ...detailTarget, status: res.status });
      }
      toast.success(
        `${req.ssotCode} ditandai ${res.status === "ACTIVE" ? "Active" : "Deprecated"}.`
      );
    } catch {
      toast.error("Gagal mengubah status requirement.");
    } finally {
      setTogglingId(null);
    }
  }

  if (requirements.length === 0) {
    return (
      <Card className="rounded-[12px] border border-dashed border-centrion-line bg-white px-6 py-16 text-center shadow-none">
        <p className="font-heading text-[16.5px] font-bold text-centrion-primary">
          Living SSOT Catalog ({kind}) masih kosong
        </p>
        <p className="mx-auto mt-1.5 max-w-md text-[13.5px] text-muted-foreground">
          Buka halaman <strong>Documents</strong> lalu klik{" "}
          <strong>Mark Ready &amp; Merge</strong> (atau{" "}
          <strong>Sync SSOT</strong> pada dokumen Ready) untuk mengisi katalog
          tunggal bernomor unik <code>{kind === "FD" ? "REQ" : "TDR"}-xxxx</code>.
        </p>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Card className="flex flex-col gap-3 rounded-[10px] border border-centrion-line bg-white px-4 py-3 shadow-none">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Badge
              variant="outline"
              className="h-7 rounded-full border-[#bbf7d0] bg-[#dcfce7] px-3 text-[12.5px] font-semibold text-[#15803d]"
            >
              {activeCount} Active
            </Badge>
            {deprecatedCount > 0 ? (
              <Badge
                variant="outline"
                className="h-7 rounded-full border-centrion-line bg-[#f1f5f9] px-3 text-[12.5px] font-semibold text-[#64748b]"
              >
                {deprecatedCount} Deprecated
              </Badge>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                void handleCopyText(
                  `Master_${projectCode}_${kind}_SSOT.md`,
                  masterMarkdown
                )
              }
              className="h-9 gap-1.5 rounded-[8px] border-centrion-line px-3 text-[13px] font-semibold text-centrion-primary hover:bg-[#eff6ff]"
            >
              <Copy className="size-3.5" />
              <span>Copy Master .md</span>
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleDownloadMaster}
              className="h-9 gap-1.5 rounded-[8px] bg-centrion-primary px-3.5 text-[13px] font-semibold text-white hover:bg-centrion-primary-hover"
            >
              <Download className="size-3.5" />
              <span>Master_{kind}_SSOT.md</span>
            </Button>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-slate-400" />
            <Input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari kode, source ref / endpoint, category, atau isi..."
              className="h-9 rounded-[8px] border-centrion-line bg-[#fcfdff] pl-9 text-[13.5px]"
            />
          </div>

          <div className="inline-flex w-fit items-center rounded-[8px] border border-centrion-line bg-[#f1f5f9] p-0.5">
            {(["ALL", "SUMMARY", "DETAIL", "GENERAL"] as const).map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setBucketFilter(b)}
                className={cn(
                  "rounded-[6px] px-2.5 py-1 text-[12px] font-semibold transition-colors",
                  bucketFilter === b
                    ? "bg-centrion-primary text-white"
                    : "text-[#475569] hover:text-centrion-primary"
                )}
              >
                {b === "ALL" ? "All" : b[0] + b.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden rounded-[12px] border border-centrion-line bg-white py-0 shadow-none">
        <Table>
          <TableHeader className="bg-[#f8f9ff]">
            <TableRow className="border-centrion-line hover:bg-[#f8f9ff]">
              <TableHead className="w-[140px] px-5 py-3 text-[13px] font-bold text-centrion-primary">
                SSOT ID
              </TableHead>
              <TableHead className="min-w-[260px] px-4 py-3 text-[13px] font-bold text-centrion-primary">
                Source Ref
              </TableHead>
              <TableHead className="min-w-[260px] px-4 py-3 text-[13px] font-bold text-centrion-primary">
                Title &amp; Category
              </TableHead>
              <TableHead className="w-[190px] px-5 py-3 text-right text-[13px] font-bold text-centrion-primary">
                Actions
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleRows.map((req) => (
              <TableRow
                key={req.id}
                onClick={() => void handleOpenDetail(req)}
                className={cn(
                  "cursor-pointer border-centrion-line transition-colors hover:bg-[#f8fbff]",
                  req.status === "DEPRECATED" && "bg-[#f8fafc] opacity-70"
                )}
              >
                <TableCell className="px-5 py-4 align-middle">
                  <div className="flex flex-col items-start gap-1.5">
                    <p className="font-mono text-[13.5px] font-bold text-centrion-primary">
                      {req.ssotCode}
                    </p>
                    <Badge
                      variant="outline"
                      className={cn(
                        "h-5 rounded-[4px] px-1.5 text-[10px] font-semibold",
                        req.status === "ACTIVE"
                          ? "border-[#bbf7d0] bg-[#dcfce7] text-[#15803d]"
                          : "border-centrion-line bg-[#e2e8f0] text-[#475569]"
                      )}
                    >
                      {req.status}
                    </Badge>
                  </div>
                </TableCell>
                <TableCell className="whitespace-normal px-4 py-4 align-middle">
                  {renderSourceRef(req.lastSourceRef)}
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11.5px] text-muted-foreground">
                      {req.lastVersionLabel ?? "—"}
                    </span>
                    <span className="rounded-[4px] bg-[#eff6ff] px-1.5 py-0.5 text-[10px] font-semibold text-centrion-primary">
                      {req.bucket}
                    </span>
                  </div>
                </TableCell>
                <TableCell className="whitespace-normal px-4 py-4 align-middle">
                  <p className="font-heading text-[14px] font-bold text-[#1e293b]">
                    {req.title}
                  </p>
                  <p className="mt-0.5 text-[12px] text-muted-foreground">
                    {req.category}
                  </p>
                </TableCell>
                <TableCell className="px-5 py-4 text-right align-middle">
                  <div className="flex items-center justify-end gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleOpenDetail(req);
                      }}
                      className="h-8 gap-1.5 px-3 text-[12px] font-semibold text-centrion-primary hover:bg-[#eff6ff]"
                    >
                      <FileText className="size-3.5" />
                      <span>Detail</span>
                    </Button>
                    {canApprove ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        disabled={togglingId === req.id}
                        title={
                          req.status === "ACTIVE" ? "Deprecate" : "Restore"
                        }
                        aria-label={
                          req.status === "ACTIVE"
                            ? `Deprecate ${req.ssotCode}`
                            : `Restore ${req.ssotCode}`
                        }
                        onClick={(e) =>
                          void handleToggleRequirementStatus(req, e)
                        }
                        className="size-8 text-[#64748b] hover:bg-[#f1f5f9] hover:text-centrion-primary"
                      >
                        {togglingId === req.id ? (
                          <Loader2 className="size-3.5 animate-spin" />
                        ) : req.status === "ACTIVE" ? (
                          <Archive className="size-3.5" />
                        ) : (
                          <RotateCcw className="size-3.5" />
                        )}
                      </Button>
                    ) : null}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      {remaining > 0 ? (
        <div className="flex items-center justify-center gap-2 pt-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => setVisibleLimit((prev) => prev + 100)}
          >
            Tampilkan 100 lagi ({remaining} tersisa)
          </Button>
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={() => setVisibleLimit(filtered.length)}
          >
            Tampilkan semua ({filtered.length})
          </Button>
        </div>
      ) : null}

      <Dialog open={detailOpen} onOpenChange={setDetailOpen}>
        <DialogContent className="max-h-[86vh] overflow-y-auto sm:max-w-[740px]">
          <DialogHeader>
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono text-[13px] font-bold text-centrion-primary">
                {detailTarget?.ssotCode}
              </span>
              {detailTarget ? (
                <Badge
                  variant="outline"
                  className={cn(
                    "h-5 rounded-[4px] px-1.5 text-[10px] font-semibold",
                    detailTarget.status === "ACTIVE"
                      ? "border-[#bbf7d0] bg-[#dcfce7] text-[#15803d]"
                      : "border-centrion-line bg-[#e2e8f0] text-[#475569]"
                  )}
                >
                  {detailTarget.status}
                </Badge>
              ) : null}
              <span className="rounded-[4px] bg-[#eff6ff] px-1.5 py-0.5 text-[10.5px] font-semibold text-centrion-primary">
                {detailTarget?.bucket}
              </span>
            </div>
            <DialogTitle className="font-heading text-[20px] text-centrion-primary">
              {detailTarget?.title}
            </DialogTitle>
            <DialogDescription>{detailTarget?.category}</DialogDescription>
            {detailTarget ? (
              <div className="pt-1">
                {renderSourceRef(detailTarget.lastSourceRef)}
              </div>
            ) : null}
          </DialogHeader>

          {detailTarget ? (
            <div className="space-y-5 pt-1">
              {/* Current Specification */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[12px] font-bold tracking-wider text-centrion-primary uppercase">
                    Spesifikasi Terbaru ({kind}{" "}
                    {detailTarget.lastVersionLabel ?? "—"})
                  </p>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() =>
                      void handleCopyText(
                        detailTarget.ssotCode,
                        detailTarget.content
                      )
                    }
                    className="h-7 gap-1 px-2 text-[11.5px] text-[#475569] hover:text-centrion-primary"
                  >
                    <Copy className="size-3" />
                    <span>Copy Content</span>
                  </Button>
                </div>
                <div className="rounded-[10px] border border-centrion-line bg-[#f8f9ff] p-3.5">
                  {renderFormattedContent(detailTarget.content, (label, text) =>
                    void handleCopyText(label, text)
                  )}
                </div>
              </div>

              {/* Revision History */}
              <div className="space-y-2.5 border-t border-centrion-line pt-4">
                <p className="text-[12px] font-bold tracking-wider text-centrion-primary uppercase">
                  Riwayat Revisi ({detailTarget.revisionCount})
                </p>

                {historyLoading ? (
                  <div className="flex items-center justify-center gap-2 py-6 text-[13px] text-muted-foreground">
                    <Loader2 className="size-4 animate-spin text-centrion-primary" />
                    <span>Memuat riwayat...</span>
                  </div>
                ) : historyItems.length > 0 ? (
                  <div className="space-y-3">
                    {historyItems.map((rev) => (
                      <div
                        key={rev.id}
                        className="rounded-[9px] border border-centrion-line bg-[#fcfdff] p-3.5 text-[13px]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <Badge
                              variant="outline"
                              className={cn(
                                "h-5 rounded-[4px] px-1.5 text-[10.5px] font-bold",
                                rev.changeType === "ADDED"
                                  ? "border-[#bbf7d0] bg-[#dcfce7] text-[#15803d]"
                                  : rev.changeType === "MODIFIED"
                                    ? "border-[#fde68a] bg-[#fef3c7] text-[#b45309]"
                                    : "border-[#fecaca] bg-[#fee2e2] text-[#b91c1c]"
                              )}
                            >
                              {rev.changeType}
                            </Badge>
                            <span className="font-semibold text-centrion-primary">
                              {kind} {rev.documentVersionLabel}
                            </span>
                            <span className="font-mono text-[11.5px] text-[#64748b]">
                              ({rev.sourceRef})
                            </span>
                          </div>
                          <span className="text-[11.5px] text-muted-foreground">
                            {rev.createdAtIso.slice(0, 10)}
                          </span>
                        </div>
                        <div className="mt-2.5">
                          {renderFormattedContent(rev.nextContent, (label, text) =>
                            void handleCopyText(label, text)
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="py-4 text-center text-[13px] text-muted-foreground">
                    Belum ada catatan revisi.
                  </p>
                )}
              </div>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
