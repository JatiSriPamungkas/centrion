"use client";

import * as React from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import type { DiffScope } from "@/lib/markdown-diff";
import type { ProjectCapabilities } from "@/lib/rbac";
import type { ComputedDiffRow, DiffSummaryCounts } from "@/lib/version-diff";
import type { VersionDataset } from "@/types/centrion";
import { Button } from "@/components/ui/button";
import { PageHeader } from "../../_components/PageHeader";
import { compareDocumentVersionsAction } from "../actions";
import { VersionDiffTable } from "./VersionDiffTable";
import { VersionDiffToolbar } from "./VersionDiffToolbar";
import { VersionFlowTimeline } from "./VersionFlowTimeline";

interface VersionWorkspaceProps {
  dataset: VersionDataset;
  initialDiffItems: ComputedDiffRow[];
  initialCounts: DiffSummaryCounts;
  initialScope: DiffScope;
  capabilities: ProjectCapabilities;
}

export function VersionWorkspace({
  dataset,
  initialDiffItems,
  initialCounts,
  initialScope,
  capabilities,
}: VersionWorkspaceProps) {
  const [sourceId, setSourceId] = React.useState(dataset.defaultSourceId);
  const [targetId, setTargetId] = React.useState(dataset.defaultTargetId);
  const [scope, setScope] = React.useState<DiffScope>(initialScope);
  const [diffItems, setDiffItems] = React.useState<ComputedDiffRow[]>(
    initialDiffItems
  );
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

  async function runComparison(
    nextSourceId: string,
    nextTargetId: string,
    nextScope: DiffScope = scope,
    forceRefresh = false
  ) {
    if (!nextSourceId || !nextTargetId) return;
    setIsComparing(true);
    try {
      const res = await compareDocumentVersionsAction({
        kind: dataset.kind,
        sourceDocId: nextSourceId,
        targetDocId: nextTargetId,
        scope: nextScope,
        forceRefresh,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      setDiffItems(res.items);
      setCounts(res.counts);
      setVisibleLimit(100);
      if (forceRefresh) {
        toast.success("Perbandingan versi dihitung ulang dari Markdown terbaru.");
      }
    } catch {
      toast.error("Gagal membandingkan versi dokumen.");
    } finally {
      setIsComparing(false);
    }
  }

  function handleSourceChange(nextId: string) {
    setSourceId(nextId);
    void runComparison(nextId, targetId, scope);
  }

  function handleTargetChange(nextId: string) {
    setTargetId(nextId);
    void runComparison(sourceId, nextId, scope);
  }

  function handleScopeChange(nextScope: DiffScope) {
    if (nextScope === scope) return;
    setScope(nextScope);
    void runComparison(sourceId, targetId, nextScope);
  }

  function handleSwap() {
    const nextSource = targetId;
    const nextTarget = sourceId;
    setSourceId(nextSource);
    setTargetId(nextTarget);
    void runComparison(nextSource, nextTarget, scope);
  }

  const filteredRows = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return diffItems.filter((item) => {
      if (!showAllLines && item.status === "unchanged") return false;
      if (!q) return true;
      return (
        item.row.category.toLowerCase().includes(q) ||
        item.row.field.toLowerCase().includes(q) ||
        (item.sourceValue ?? "").toLowerCase().includes(q) ||
        (item.targetValue ?? "").toLowerCase().includes(q)
      );
    });
  }, [diffItems, showAllLines, searchQuery]);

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

      {!sourceVersion || !targetVersion ? (
        <div className="flex flex-col items-center justify-center gap-3 rounded-[12px] border border-dashed border-centrion-line bg-white px-6 py-16 text-center">
          <p className="font-heading text-[17px] font-bold text-centrion-primary">
            Belum ada dokumen {dataset.sourceLabelPrefix}
          </p>
          <p className="max-w-md text-[13.5px] text-muted-foreground">
            {capabilities.canUploadDocument
              ? `Unggah dokumen ${dataset.breadcrumbLabel} (${dataset.sourceLabelPrefix}) di halaman Documents untuk mulai membangun timeline versi dan perbandingan.`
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
            counts={counts}
            showAllLines={showAllLines}
            searchQuery={searchQuery}
            isComparing={isComparing}
            onSourceChange={handleSourceChange}
            onTargetChange={handleTargetChange}
            onScopeChange={handleScopeChange}
            onSwap={handleSwap}
            onToggleAllLines={() => setShowAllLines((prev) => !prev)}
            onSearchChange={setSearchQuery}
            onRecalculate={() =>
              void runComparison(sourceId, targetId, scope, true)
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
                hasFilter={Boolean(searchQuery.trim()) || !showAllLines}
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
