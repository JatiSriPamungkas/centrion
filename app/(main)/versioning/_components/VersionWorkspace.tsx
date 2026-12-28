"use client";

import * as React from "react";
import Link from "next/link";
import { BookOpen, GitCompareArrows, GitMerge, Plus } from "lucide-react";
import { toast } from "sonner";
import type { DiffScope } from "@/lib/markdown-diff";
import type { ProjectCapabilities } from "@/lib/rbac";
import type { ComputedDiffRow, DiffSummaryCounts } from "@/lib/version-diff";
import { cn } from "@/lib/utils";
import type {
  DiffStatus,
  SsotBucket,
  SsotRequirementItem,
  VersionDataset,
} from "@/types/centrion";
import { Button } from "@/components/ui/button";
import { PageHeader } from "../../_components/PageHeader";
import { compareDocumentVersionsAction } from "../actions";
import { LivingCatalogPanel } from "./LivingCatalogPanel";
import { VersionDiffTable } from "./VersionDiffTable";
import {
  VersionDiffToolbar,
  type CompareShortcut,
} from "./VersionDiffToolbar";
import { VersionFlowTimeline } from "./VersionFlowTimeline";

interface VersionWorkspaceProps {
  dataset: VersionDataset;
  initialDiffItems: ComputedDiffRow[];
  initialCounts: DiffSummaryCounts;
  initialScope: DiffScope;
  compareMode: "ssot" | "markdown";
  baselineDocId: string;
  unmergedReadyCount: number;
  catalogRequirements: SsotRequirementItem[];
  masterMarkdown: string;
  projectCode: string;
  capabilities: ProjectCapabilities;
}

export function VersionWorkspace({
  dataset,
  initialDiffItems,
  initialCounts,
  initialScope,
  compareMode: initialCompareMode,
  baselineDocId,
  unmergedReadyCount,
  catalogRequirements,
  masterMarkdown,
  projectCode,
  capabilities,
}: VersionWorkspaceProps) {
  const [activeView, setActiveView] = React.useState<"compare" | "catalog">(
    "compare"
  );
  const [sourceId, setSourceId] = React.useState(dataset.defaultSourceId);
  const [targetId, setTargetId] = React.useState(dataset.defaultTargetId);
  const [scope, setScope] = React.useState<DiffScope>(initialScope);
  const [compareMode, setCompareMode] = React.useState<"ssot" | "markdown">(
    initialCompareMode
  );
  const [activeShortcut, setActiveShortcut] =
    React.useState<CompareShortcut>("latest");
  const [statusFilter, setStatusFilter] = React.useState<"ALL" | DiffStatus>(
    "ALL"
  );
  const [bucketFilter, setBucketFilter] = React.useState<"ALL" | SsotBucket>(
    "ALL"
  );
  const [diffItems, setDiffItems] =
    React.useState<ComputedDiffRow[]>(initialDiffItems);
  const [counts, setCounts] = React.useState<DiffSummaryCounts>(initialCounts);
  const [showAllLines, setShowAllLines] = React.useState(true);
  const [searchQuery, setSearchQuery] = React.useState("");
  const [isComparing, setIsComparing] = React.useState(false);
  const [visibleLimit, setVisibleLimit] = React.useState(100);

  const sourceVersion =
    dataset.versions.find((v) => v.id === sourceId) ?? dataset.versions[0];
  const targetVersion =
    dataset.versions.find((v) => v.id === targetId) ??
    dataset.versions[dataset.versions.length - 1];

  async function runComparison(params: {
    nextSourceId: string;
    nextTargetId: string;
    nextScope?: DiffScope;
    nextBucket?: "ALL" | SsotBucket;
    forceRefresh?: boolean;
  }) {
    const {
      nextSourceId,
      nextTargetId,
      nextScope = scope,
      nextBucket = bucketFilter,
      forceRefresh = false,
    } = params;
    if (!nextSourceId || !nextTargetId) return;
    setIsComparing(true);
    try {
      const res = await compareDocumentVersionsAction({
        kind: dataset.kind,
        sourceDocId: nextSourceId,
        targetDocId: nextTargetId,
        scope: nextScope,
        bucketFilter: nextBucket,
        forceRefresh,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setDiffItems(res.items);
      setCounts(res.counts);
      setCompareMode(res.mode);
      setVisibleLimit(100);
      if (forceRefresh) {
        toast.success(
          res.mode === "ssot"
            ? "Snapshot SSOT dihitung ulang."
            : "Perbandingan versi dihitung ulang dari Markdown terbaru."
        );
      }
    } catch {
      toast.error("Gagal membandingkan versi dokumen.");
    } finally {
      setIsComparing(false);
    }
  }

  function handleShortcutChange(shortcut: CompareShortcut) {
    setActiveShortcut(shortcut);
    if (dataset.versions.length < 2) return;
    if (shortcut === "latest") {
      const s = dataset.versions[dataset.versions.length - 2].id;
      const t = dataset.versions[dataset.versions.length - 1].id;
      setSourceId(s);
      setTargetId(t);
      void runComparison({ nextSourceId: s, nextTargetId: t });
    } else if (shortcut === "baseline") {
      const s = baselineDocId || dataset.versions[0].id;
      const t = dataset.versions[dataset.versions.length - 1].id;
      setSourceId(s);
      setTargetId(t);
      void runComparison({ nextSourceId: s, nextTargetId: t });
    }
  }

  function normalizeChronologicalPair(
    nextSourceId: string,
    nextTargetId: string
  ): { source: string; target: string; swapped: boolean } {
    const srcIdx = dataset.versions.findIndex((v) => v.id === nextSourceId);
    const tgtIdx = dataset.versions.findIndex((v) => v.id === nextTargetId);
    if (srcIdx >= 0 && tgtIdx >= 0 && srcIdx > tgtIdx) {
      return { source: nextTargetId, target: nextSourceId, swapped: true };
    }
    return { source: nextSourceId, target: nextTargetId, swapped: false };
  }

  function applyVersionPair(nextSourceId: string, nextTargetId: string) {
    const { source, target, swapped } = normalizeChronologicalPair(
      nextSourceId,
      nextTargetId
    );
    if (swapped) {
      const srcLabel =
        dataset.versions.find((v) => v.id === source)?.version ?? "";
      const tgtLabel =
        dataset.versions.find((v) => v.id === target)?.version ?? "";
      toast.info(
        `Diurutkan otomatis dari versi lama ke baru: ${dataset.sourceLabelPrefix} ${srcLabel} → ${dataset.sourceLabelPrefix} ${tgtLabel}.`
      );
    }
    setActiveShortcut("custom");
    setSourceId(source);
    setTargetId(target);
    void runComparison({ nextSourceId: source, nextTargetId: target });
  }

  function handleSourceChange(nextId: string) {
    applyVersionPair(nextId, targetId);
  }

  function handleTargetChange(nextId: string) {
    applyVersionPair(sourceId, nextId);
  }

  function handleScopeChange(nextScope: DiffScope) {
    if (nextScope === scope) return;
    setScope(nextScope);
    void runComparison({
      nextSourceId: sourceId,
      nextTargetId: targetId,
      nextScope,
    });
  }

  function handleBucketFilterChange(nextBucket: "ALL" | SsotBucket) {
    setBucketFilter(nextBucket);
    void runComparison({
      nextSourceId: sourceId,
      nextTargetId: targetId,
      nextBucket,
    });
  }

  const filteredRows = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return diffItems.filter((item) => {
      if (statusFilter !== "ALL" && item.status !== statusFilter) return false;
      if (!showAllLines && item.status === "unchanged") return false;
      if (!q) return true;
      return (
        item.row.category.toLowerCase().includes(q) ||
        item.row.field.toLowerCase().includes(q) ||
        (item.sourceValue ?? "").toLowerCase().includes(q) ||
        (item.targetValue ?? "").toLowerCase().includes(q)
      );
    });
  }, [diffItems, showAllLines, statusFilter, searchQuery]);

  const visibleRows = React.useMemo(
    () => filteredRows.slice(0, visibleLimit),
    [filteredRows, visibleLimit]
  );
  const remainingCount = Math.max(0, filteredRows.length - visibleRows.length);

  return (
    <div className="space-y-6">
      <PageHeader
        title={dataset.title}
        subtitle={dataset.subtitle}
        breadcrumbs={[
          { label: "Document Versioning", href: "/versioning/fd" },
          { label: dataset.breadcrumbLabel },
        ]}
        action={
          capabilities.canUploadDocument ? (
            <Button
              asChild
              className="h-[42px] gap-2 rounded-[9px] bg-centrion-primary px-4.5 font-heading text-[14.5px] font-semibold text-white hover:bg-centrion-primary-hover"
            >
              <Link href="/documents">
                <Plus className="size-4" />
                <span>Add Document</span>
              </Link>
            </Button>
          ) : undefined
        }
      />

      {/* View Switcher: Version Compare | Living Catalog */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex items-center rounded-[9px] bg-centrion-sidebar/90 p-1">
          <button
            type="button"
            onClick={() => setActiveView("compare")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-[7px] px-4 py-1.5 text-[13.5px] font-semibold transition-colors",
              activeView === "compare"
                ? "bg-centrion-active text-centrion-primary"
                : "text-centrion-deep/75 hover:text-centrion-primary"
            )}
          >
            <GitCompareArrows className="size-4" />
            <span>Version Compare</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveView("catalog")}
            className={cn(
              "inline-flex items-center gap-1.5 rounded-[7px] px-4 py-1.5 text-[13.5px] font-semibold transition-colors",
              activeView === "catalog"
                ? "bg-centrion-active text-centrion-primary"
                : "text-centrion-deep/75 hover:text-centrion-primary"
            )}
          >
            <BookOpen className="size-4" />
            <span>Living Catalog ({catalogRequirements.length})</span>
          </button>
        </div>

        {unmergedReadyCount > 0 && capabilities.canApproveDocument ? (
          <Link
            href="/documents"
            className="inline-flex items-center gap-1.5 rounded-[8px] border border-centrion-amber bg-[#fffbeb] px-3 py-1.5 text-[12.5px] font-semibold text-[#92400e] transition-colors hover:bg-[#fef3c7]"
          >
            <GitMerge className="size-3.5" />
            <span>
              {unmergedReadyCount} dokumen Ready belum di-merge ke SSOT → Merge
              di Documents
            </span>
          </Link>
        ) : null}
      </div>

      {activeView === "catalog" ? (
        <LivingCatalogPanel
          projectCode={projectCode}
          kind={dataset.kind}
          initialRequirements={catalogRequirements}
          masterMarkdown={masterMarkdown}
          canApprove={capabilities.canApproveDocument}
        />
      ) : !sourceVersion || !targetVersion ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-[12px] border border-dashed border-centrion-line bg-white px-6 py-16 text-center">
          <p className="font-heading text-[17px] font-bold text-centrion-primary">
            Belum ada dokumen {dataset.sourceLabelPrefix}
          </p>
          <p className="max-w-md text-[13.5px] text-muted-foreground">
            {capabilities.canUploadDocument
              ? `Unggah dokumen ${dataset.breadcrumbLabel} (${dataset.sourceLabelPrefix}) di halaman Documents untuk mulai membangun Living SSOT Catalog dan perbandingan.`
              : `Belum ada dokumen ${dataset.breadcrumbLabel} (${dataset.sourceLabelPrefix}) yang tersedia untuk dibandingkan.`}
          </p>
          {capabilities.canUploadDocument ? (
            <Button
              asChild
              className="mt-1 gap-2 bg-centrion-primary text-white hover:bg-centrion-primary-hover"
            >
              <Link href="/documents">
                <Plus className="size-4" />
                <span>Upload {dataset.sourceLabelPrefix} PDF</span>
              </Link>
            </Button>
          ) : null}
        </div>
      ) : (
        <>
          <VersionFlowTimeline
            versions={dataset.versions}
            totalVersionCount={dataset.totalVersionCount}
            sourceId={sourceVersion.id}
            targetId={targetVersion.id}
            onSelectVersion={handleTargetChange}
          />

          <VersionDiffToolbar
            prefix={dataset.sourceLabelPrefix}
            versions={dataset.versions}
            sourceId={sourceVersion.id}
            targetId={targetVersion.id}
            scope={scope}
            compareMode={compareMode}
            activeShortcut={activeShortcut}
            statusFilter={statusFilter}
            bucketFilter={bucketFilter}
            counts={counts}
            showAllLines={showAllLines}
            searchQuery={searchQuery}
            isComparing={isComparing}
            onSourceChange={handleSourceChange}
            onTargetChange={handleTargetChange}
            onScopeChange={handleScopeChange}
            onShortcutChange={handleShortcutChange}
            onStatusFilterChange={setStatusFilter}
            onBucketFilterChange={handleBucketFilterChange}
            onToggleAllLines={() => setShowAllLines((prev) => !prev)}
            onSearchChange={setSearchQuery}
            onRecalculate={() =>
              void runComparison({
                nextSourceId: sourceId,
                nextTargetId: targetId,
                nextScope: scope,
                nextBucket: bucketFilter,
                forceRefresh: true,
              })
            }
          />

          {dataset.versions.length < 2 ? (
            <div className="rounded-[12px] border border-dashed border-centrion-line bg-white px-6 py-12 text-center text-[13.5px] text-muted-foreground">
              Baru tersedia 1 versi {dataset.sourceLabelPrefix}. Unggah minimal
              2 versi dokumen untuk melihat perbandingan.
            </div>
          ) : (
            <div className="space-y-3">
              <VersionDiffTable
                prefix={dataset.sourceLabelPrefix}
                source={sourceVersion}
                target={targetVersion}
                rows={visibleRows}
                isComparing={isComparing}
                hasFilter={
                  Boolean(searchQuery.trim()) ||
                  !showAllLines ||
                  statusFilter !== "ALL" ||
                  bucketFilter !== "ALL"
                }
              />
              {remainingCount > 0 ? (
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setVisibleLimit((prev) => prev + 100)}
                    className="h-9 rounded-[8px] border-centrion-line bg-white px-4 text-[13px] font-semibold text-centrion-primary hover:bg-[#eff6ff]"
                  >
                    Tampilkan 100 lagi ({remainingCount} tersisa)
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => setVisibleLimit(filteredRows.length)}
                    className="h-9 rounded-[8px] px-3 text-[13px] font-medium text-[#64748b] hover:text-centrion-primary"
                  >
                    Tampilkan semua ({filteredRows.length})
                  </Button>
                </div>
              ) : null}
            </div>
          )}
        </>
      )}
    </div>
  );
}
