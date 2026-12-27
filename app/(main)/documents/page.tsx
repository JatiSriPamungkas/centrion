import { IDMS_DOCUMENTS } from "@/data/idms";
import { PageHeader } from "../_components/PageHeader";
import { DocumentsWorkspace } from "./_components/DocumentsWorkspace";

export default function DocumentsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Documents"
        subtitle="Upload PDF documents, convert and review Markdown (.md), and mark ready for version comparison."
        breadcrumbs={[{ label: "Documents" }]}
      />
      <DocumentsWorkspace initialDocuments={IDMS_DOCUMENTS} />
    </div>
  );
}
