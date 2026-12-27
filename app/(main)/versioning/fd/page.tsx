import { FD_VERSION_DATASET } from "@/data/idms";
import { VersionWorkspace } from "../_components/VersionWorkspace";

export default function FunctionalDesignVersioningPage() {
  return <VersionWorkspace dataset={FD_VERSION_DATASET} />;
}
