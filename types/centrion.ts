export type DocumentKind = "FD" | "TD";

export type DocumentStatus = "Ready" | "Draft";

export type DocumentRevisionMode = "BASELINE" | "INCREMENTAL";

export type SsotBucket = "SUMMARY" | "DETAIL" | "GENERAL";

export type SsotRequirementStatus = "ACTIVE" | "DEPRECATED";

export type SsotChangeType = "ADDED" | "MODIFIED" | "DEPRECATED";

export type DiffStatus = "added" | "modified" | "breaking" | "unchanged";

export type HttpMethod = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";

export type FieldTag = "New" | "Breaking";

export interface UserProfile {
  name: string;
  role: string;
  email: string;
  avatarUrl: string;
}

export interface ProjectEnvironment {
  id: string;
  label: string;
  url: string;
  kind: "development" | "production";
}

export interface ProjectInfo {
  id: string;
  code: string;
  name: string;
  updatedAgo: string;
  summaryParagraphs: string[];
  environments: ProjectEnvironment[];
}

export interface BusinessRule {
  id: string;
  menu: string;
  description: string;
  message: string;
}

export interface ApiHeaderField {
  name: string;
  type: string;
  required: boolean;
  description: string;
  example?: string;
}

export interface ApiQueryParam {
  name: string;
  type: string;
  required: boolean;
  description: string;
  example?: string;
}

export interface ApiBodyField {
  name: string;
  type: string;
  mandatory: boolean;
  description: string;
  versionHistory: string;
  tag?: FieldTag;
}

export interface ApiEndpoint {
  id: string;
  service: string;
  method: HttpMethod;
  path: string;
  description: string;
  badge?: "Breaking Change" | "New";
  breakingNote?: string;
  headers: ApiHeaderField[];
  queryParams: ApiQueryParam[];
  body: ApiBodyField[];
  mockBodyJson: string;
}

export interface MiniVersionNode {
  id: string;
  title: string;
  description: string;
  date: string;
  href: string;
}

export interface MiniVersionGroup {
  id: string;
  kind: DocumentKind;
  label: string;
  rows: MiniVersionNode[][];
}

export interface VersionNode {
  id: string;
  version: string;
  title: string;
  date: string;
  isoDate: string;
}

export interface DiffRow {
  id: string;
  category: string;
  field: string;
  emptyLabel?: string;
  /** Optional explicit override when comparing default pair; otherwise inferred. */
  statusByTarget?: Record<string, DiffStatus>;
  /** Values keyed by VersionNode.id */
  values: Record<string, string | null>;
}

export interface VersionDataset {
  kind: DocumentKind;
  title: string;
  subtitle: string;
  breadcrumbLabel: string;
  sourceLabelPrefix: string;
  totalVersionCount: number;
  defaultSourceId: string;
  defaultTargetId: string;
  versions: VersionNode[];
  rows: DiffRow[];
}

export interface DocumentItem {
  id: string;
  filename: string;
  kind: DocumentKind;
  versionLabel: string;
  status: DocumentStatus;
  revisionMode: DocumentRevisionMode;
  previousDocumentId: string | null;
  mergedCount: number;
  sourcePdf: string;
  dateLabel: string;
  title: string;
  markdown: string;
}

export interface SsotRequirementItem {
  id: string;
  ssotCode: string;
  kind: DocumentKind;
  bucket: SsotBucket;
  category: string;
  title: string;
  content: string;
  status: SsotRequirementStatus;
  lastSourceRef: string;
  lastVersionLabel: string | null;
  firstVersionLabel: string | null;
  revisionCount: number;
  updatedAtIso: string;
}

export interface SsotRevisionHistoryItem {
  id: string;
  ssotCode: string;
  documentVersionLabel: string;
  documentTitle: string;
  sourceRef: string;
  changeType: SsotChangeType;
  prevContent: string | null;
  nextContent: string;
  createdAtIso: string;
}

export interface MergeCandidatePreview {
  candidateKey: string;
  bucket: SsotBucket;
  category: string;
  title: string;
  sourceRef: string;
  content: string;
  suggestedMatchId: string | null;
  suggestedMatchCode: string | null;
  suggestedMatchTitle: string | null;
  suggestedScore: number;
}

export interface MergeMappingInput {
  candidateKey: string;
  targetRequirementId: string | null;
}
