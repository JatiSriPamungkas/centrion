import { Suspense } from "react";
import { getDocumentsData } from "@/lib/queries";
import { PageHeader } from "../_components/PageHeader";
import { DocumentsWorkspace } from "./_components/DocumentsWorkspace";

async function DocumentsContent() {
  const { documents, capabilities } = await getDocumentsData();
  return (
    <DocumentsWorkspace
      initialDocuments={documents}
      capabilities={capabilities}
    />
  );
}

function DocumentsFallback() {
  return (
    <div className="h-[calc(100vh-195px)] min-h-[520px] animate-pulse rounded-[12px] border border-centrion-line bg-white" />
  );
}

export default function DocumentsPage() {
  return (
    <div className="space-y-6">
      <PageHeader
        title="Documents"
        subtitle="Upload PDF documents, convert and review Markdown (.md), and mark ready for version comparison."
        breadcrumbs={[{ label: "Documents" }]}
      />
      <Suspense fallback={<DocumentsFallback />}>
        <DocumentsContent />
      </Suspense>
    </div>
  );
}
