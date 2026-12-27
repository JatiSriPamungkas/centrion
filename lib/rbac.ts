import type {
  ProjectMemberRole,
  UserRole,
} from "@/lib/generated/prisma/enums";

export type Permission =
  | "project:view"
  | "document:upload"
  | "document:edit"
  | "document:approve"
  | "document:delete"
  | "spec:edit"
  | "spec:resync"
  | "member:invite"
  | "member:manage"
  | "admin:access";

export const ROLE_DISPLAY_LABELS: Record<UserRole | ProjectMemberRole, string> = {
  ADMIN: "Administrator",
  OWNER: "Project Owner",
  SA: "System Analyst",
  PM: "Project Manager",
  DEVELOPER: "Developer",
  QA: "QA Engineer",
  VIEWER: "Viewer",
};

const PROJECT_ROLE_PERMISSIONS: Record<ProjectMemberRole, Permission[]> = {
  OWNER: [
    "project:view",
    "document:upload",
    "document:edit",
    "document:approve",
    "document:delete",
    "spec:edit",
    "spec:resync",
    "member:invite",
    "member:manage",
  ],
  SA: [
    "project:view",
    "document:upload",
    "document:edit",
    "document:approve",
    "document:delete",
    "spec:edit",
    "spec:resync",
    "member:invite",
  ],
  PM: [
    "project:view",
    "document:upload",
    "document:approve",
    "member:invite",
  ],
  DEVELOPER: ["project:view"],
  QA: ["project:view"],
  VIEWER: ["project:view"],
};

export function hasProjectPermission(
  globalRole: UserRole,
  projectRole: ProjectMemberRole | null,
  permission: Permission
): boolean {
  if (globalRole === "ADMIN") {
    return true;
  }
  if (permission === "admin:access") {
    return false;
  }
  if (!projectRole) {
    return false;
  }
  return PROJECT_ROLE_PERMISSIONS[projectRole].includes(permission);
}

export interface ProjectCapabilities {
  canUploadDocument: boolean;
  canEditDocument: boolean;
  canApproveDocument: boolean;
  canDeleteDocument: boolean;
  canEditSpec: boolean;
  canResync: boolean;
  canInviteMembers: boolean;
  isReadOnly: boolean;
}

export function getProjectCapabilities(
  globalRole: UserRole,
  projectRole: ProjectMemberRole | null
): ProjectCapabilities {
  const canUploadDocument = hasProjectPermission(
    globalRole,
    projectRole,
    "document:upload"
  );
  const canEditDocument = hasProjectPermission(
    globalRole,
    projectRole,
    "document:edit"
  );
  const canApproveDocument = hasProjectPermission(
    globalRole,
    projectRole,
    "document:approve"
  );
  const canDeleteDocument = hasProjectPermission(
    globalRole,
    projectRole,
    "document:delete"
  );
  const canEditSpec = hasProjectPermission(globalRole, projectRole, "spec:edit");
  const canResync = hasProjectPermission(globalRole, projectRole, "spec:resync");
  const canInviteMembers = hasProjectPermission(
    globalRole,
    projectRole,
    "member:invite"
  );

  return {
    canUploadDocument,
    canEditDocument,
    canApproveDocument,
    canDeleteDocument,
    canEditSpec,
    canResync,
    canInviteMembers,
    isReadOnly:
      !canUploadDocument &&
      !canEditDocument &&
      !canDeleteDocument &&
      !canEditSpec &&
      !canResync,
  };
}
