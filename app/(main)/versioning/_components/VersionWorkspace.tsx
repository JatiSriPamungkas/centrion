"use client";

import * as React from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import type { ProjectCapabilities } from "@/lib/rbac";
import { computeDiffRows } from "@/lib/version-diff";
import type { VersionDataset } from "@/types/centrion";
import { Button } from "@/components/ui/button";
import { PageHeader } from "../../_components/PageHeader";
import { VersionDiffTable } from "./VersionDiffTable";
import { VersionDiffToolbar } from "./VersionDiffToolbar";
import { VersionFlowTimeline } from "./VersionFlowTimeline";

interface VersionWorkspaceProps {
  dataset: VersionDataset;
  capabilities: ProjectCapabilities;
}

export function VersionWorkspace({
  dataset,
  capabilities,
}: VersionWorkspaceProps) {
  const [sourceId, setSourceId] = React.useState(dataset.defaultSourceId);
  const [targetId, setTargetId] = React.useState(dataset.defaultTargetId);
  const [showAllLines, setShowAllLines] = React.useState(true);

  const sourceVersion =
    dataset.versions.find((v) => v.id === sourceId) ?? dataset.versions[0];
  const targetVersion =
    dataset.versions.find((v) => v.id === targetId) ??
    dataset.versions[dataset.versions.length - 1];

  const { items, counts } = React.useMemo(
    () => computeDiffRows(dataset.rows, sourceVersion.id, targetVersion.id),
    [dataset.rows, sourceVersion.id, targetVersion.id]
  );

  const visibleRows = React.useMemo(
    () =>
      showAllLines ? items : items.filter((item) => item.status !== "unchanged"),
    [items, showAllLines]
  );

  function handleSwap() {
    setSourceId(targetId);
    setTargetId(sourceId);
  }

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

      <VersionFlowTimeline
        versions={dataset.versions}
        totalVersionCount={dataset.totalVersionCount}
        sourceId={sourceVersion.id}
        targetId={targetVersion.id}
        onSelectVersion={setTargetId}
      />

      <VersionDiffToolbar
        prefix={dataset.sourceLabelPrefix}
        versions={dataset.versions}
        sourceId={sourceVersion.id}
        targetId={targetVersion.id}
        counts={counts}
        showAllLines={showAllLines}
        onSourceChange={setSourceId}
        onTargetChange={setTargetId}
        onSwap={handleSwap}
        onToggleAllLines={() => setShowAllLines((prev) => !prev)}
      />

      <VersionDiffTable
        prefix={dataset.sourceLabelPrefix}
        source={sourceVersion}
        target={targetVersion}
        rows={visibleRows}
      />
    </div>
  );
}
