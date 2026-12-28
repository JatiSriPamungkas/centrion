"use client";

import * as React from "react";
import {
  Archive,
  Copy,
  Download,
  History,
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
  const [historyOpen, setHistoryOpen] = React.useState(false);
  const [historyTarget, setHistoryTarget] =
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

  async function handleCopyMaster() {
    try {
      await navigator.clipboard.writeText(masterMarkdown);
      toast.success(`Master_${projectCode}_${kind}_SSOT.md disalin.`);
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

  async function handleOpenHistory(req: SsotRequirementItem) {
    setHistoryTarget(req);
    setHistoryOpen(true);
    setHistoryLoading(true);
    setHistoryItems([]);
    try {
      const res = await getRequirementHistoryAction({ requirementId: req.id });
      if (!res.ok) {
        toast.error(res.error);
        setHistoryOpen(false);
        return;
      }
      setHistoryItems(res.history);
    } catch {
      toast.error("Gagal memuat riwayat revisi.");
      setHistoryOpen(false);
    } finally {
      setHistoryLoading(false);
    }
  }

  async function handleToggleRequirementStatus(req: SsotRequirementItem) {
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
              onClick={handleCopyMaster}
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
              placeholder="Cari REQ-xxxx, source ref, category, atau isi..."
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
        <Table className="table-fixed">
          <TableHeader className="bg-[#f8f9ff]">
            <TableRow className="border-centrion-line hover:bg-[#f8f9ff]">
              <TableHead className="w-[125px] px-4 py-3 text-[13px] font-bold text-centrion-primary">
                SSOT ID
              </TableHead>
              <TableHead className="w-[140px] px-3 py-3 text-[13px] font-bold text-centrion-primary">
                Source Ref
              </TableHead>
              <TableHead className="w-[210px] px-3 py-3 text-[13px] font-bold text-centrion-primary">
                Title &amp; Category
              </TableHead>
              <TableHead className="px-3 py-3 text-[13px] font-bold text-centrion-primary">
                Content
              </TableHead>
              <TableHead className="w-[165px] px-4 py-3 text-right text-[13px] font-bold text-centrion-primary">
                Actions
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {visibleRows.map((req) => (
              <TableRow
                key={req.id}
                className={cn(
                  "border-centrion-line",
                  req.status === "DEPRECATED" && "bg-[#f8fafc] opacity-70"
                )}
              >
                <TableCell className="px-4 py-3.5 align-top">
                  <p className="font-mono text-[13px] font-bold text-centrion-primary">
                    {req.ssotCode}
                  </p>
                  <Badge
                    variant="outline"
                    className={cn(
                      "mt-1.5 h-5 rounded-[4px] px-1.5 text-[10px] font-semibold",
                      req.status === "ACTIVE"
                        ? "border-[#bbf7d0] bg-[#dcfce7] text-[#15803d]"
                        : "border-centrion-line bg-[#e2e8f0] text-[#475569]"
                    )}
                  >
                    {req.status}
                  </Badge>
                </TableCell>
                <TableCell className="whitespace-normal px-3 py-3.5 align-top text-[12.5px]">
                  <p className="font-mono font-semibold text-centrion-deep">
                    {req.lastSourceRef}
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                    {req.lastVersionLabel ?? "—"}
                  </p>
                  <span className="mt-1 inline-block rounded-[4px] bg-[#eff6ff] px-1.5 py-0.5 text-[10px] font-semibold text-centrion-primary">
                    {req.bucket}
                  </span>
                </TableCell>
                <TableCell className="whitespace-normal break-words px-3 py-3.5 align-top">
                  <p className="font-heading text-[13.5px] font-bold text-[#1e293b]">
                    {req.title}
                  </p>
                  <p className="mt-0.5 text-[11.5px] text-muted-foreground">
                    {req.category}
                  </p>
                </TableCell>
                <TableCell className="whitespace-normal px-3 py-3.5 align-top text-[13px] leading-relaxed text-[#334155]">
                  <div className="max-h-[200px] overflow-y-auto whitespace-pre-wrap break-words pr-1">
                    {req.content}
                  </div>
                </TableCell>
                <TableCell className="px-4 py-3.5 text-right align-top">
                  <div className="flex flex-col items-end gap-1.5">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => handleOpenHistory(req)}
                      className="h-7 gap-1 px-2.5 text-[11.5px] font-semibold text-centrion-primary"
                    >
                      <History className="size-3" />
                      <span>History ({req.revisionCount})</span>
                    </Button>
                    {canApprove ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={togglingId === req.id}
                        onClick={() => handleToggleRequirementStatus(req)}
                        className="h-7 gap-1 px-2 text-[11.5px] text-[#64748b] hover:text-centrion-primary"
                      >
                        {togglingId === req.id ? (
                          <Loader2 className="size-3 animate-spin" />
                        ) : req.status === "ACTIVE" ? (
                          <Archive className="size-3" />
                        ) : (
                          <RotateCcw className="size-3" />
                        )}
                        <span>
                          {req.status === "ACTIVE" ? "Deprecate" : "Restore"}
                        </span>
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

      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="max-h-[82vh] overflow-y-auto sm:max-w-[620px]">
          <DialogHeader>
            <DialogTitle className="font-heading text-centrion-primary">
              Riwayat Revisi — {historyTarget?.ssotCode}
            </DialogTitle>
            <DialogDescription>{historyTarget?.title}</DialogDescription>
          </DialogHeader>

          {historyLoading ? (
            <div className="flex items-center justify-center gap-2 py-8 text-[13.5px] text-muted-foreground">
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
                    <div className="flex items-center gap-2">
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
                  <p className="mt-2 whitespace-pre-wrap break-words text-[12.5px] leading-relaxed text-[#1e293b]">
                    {rev.nextContent}
                  </p>
                </div>
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-[13px] text-muted-foreground">
              Belum ada catatan revisi.
            </p>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
