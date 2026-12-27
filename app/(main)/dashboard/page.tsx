import { Suspense } from "react";
import { getDashboardData } from "@/lib/queries";
import { PageHeader } from "../_components/PageHeader";
import { ProjectRightRail } from "./_components/ProjectRightRail";
import { SpecificationSection } from "./_components/SpecificationSection";
import { SummaryCard } from "./_components/SummaryCard";

async function DashboardContent() {
  const { project, businessRules, endpoints, versionGroups, capabilities } =
    await getDashboardData();

  return (
    <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
      <div className="min-w-0 flex-1 space-y-6">
        <SummaryCard
          paragraphs={project.summaryParagraphs}
          canResync={capabilities.canResync}
        />
        <SpecificationSection
          businessRules={businessRules}
          endpoints={endpoints}
          canResync={capabilities.canResync}
        />
      </div>

      <ProjectRightRail project={project} versionGroups={versionGroups} />
    </div>
  );
}

function DashboardFallback() {
  return (
    <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
      <div className="min-w-0 flex-1 space-y-6">
        <div className="h-[240px] animate-pulse rounded-[12px] border border-centrion-line bg-white" />
        <div className="h-[360px] animate-pulse rounded-[12px] border border-centrion-line bg-white" />
      </div>
      <div className="h-[520px] w-full animate-pulse rounded-[12px] border border-centrion-line bg-white xl:w-[350px] 2xl:w-[382px]" />
    </div>
  );
}

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        subtitle="Centralized overview of your FD/TD document versions, pending approvals, and recent project updates."
        breadcrumbs={[{ label: "Dashboard" }]}
      />

      <Suspense fallback={<DashboardFallback />}>
        <DashboardContent />
      </Suspense>
    </div>
  );
}
