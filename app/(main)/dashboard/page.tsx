import {
  IDMS_API_ENDPOINTS,
  IDMS_BUSINESS_RULES,
  IDMS_MINI_VERSION_GROUPS,
  IDMS_PROJECT,
} from "@/data/idms";
import { PageHeader } from "../_components/PageHeader";
import { ProjectRightRail } from "./_components/ProjectRightRail";
import { SpecificationSection } from "./_components/SpecificationSection";
import { SummaryCard } from "./_components/SummaryCard";

export default function DashboardPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Dashboard"
        subtitle="Centralized overview of your FD/TD document versions, pending approvals, and recent project updates."
        breadcrumbs={[{ label: "Dashboard" }]}
      />

      <div className="flex flex-col gap-6 xl:flex-row xl:items-start">
        <div className="min-w-0 flex-1 space-y-6">
          <SummaryCard paragraphs={IDMS_PROJECT.summaryParagraphs} />
          <SpecificationSection
            businessRules={IDMS_BUSINESS_RULES}
            endpoints={IDMS_API_ENDPOINTS}
          />
        </div>

        <ProjectRightRail
          project={IDMS_PROJECT}
          versionGroups={IDMS_MINI_VERSION_GROUPS}
        />
      </div>
    </div>
  );
}
