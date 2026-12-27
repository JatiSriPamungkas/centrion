import { Suspense } from "react";
import { getVersionDataset } from "@/lib/queries";
import { VersionWorkspace } from "../_components/VersionWorkspace";

async function TdVersionContent() {
  const { dataset, capabilities } = await getVersionDataset("TD");
  return <VersionWorkspace dataset={dataset} capabilities={capabilities} />;
}

function VersionFallback() {
  return (
    <div className="space-y-6">
      <div className="h-[88px] animate-pulse rounded-[12px] bg-white/70" />
      <div className="h-[160px] animate-pulse rounded-[12px] border border-centrion-line bg-white" />
      <div className="h-[420px] animate-pulse rounded-[12px] border border-centrion-line bg-white" />
    </div>
  );
}

export default function TechnicalDesignVersioningPage() {
  return (
    <Suspense fallback={<VersionFallback />}>
      <TdVersionContent />
    </Suspense>
  );
}
