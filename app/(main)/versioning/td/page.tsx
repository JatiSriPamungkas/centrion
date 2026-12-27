import { TD_VERSION_DATASET } from "@/data/idms";
import { VersionWorkspace } from "../_components/VersionWorkspace";

export default function TechnicalDesignVersioningPage() {
  return <VersionWorkspace dataset={TD_VERSION_DATASET} />;
}
