import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { ProjectMemberRole, UserRole } from "@/lib/generated/prisma/enums";
import { prisma } from "@/lib/prisma";
import { hasProjectPermission, type Permission } from "@/lib/rbac";
import { getSession } from "@/lib/session";

export interface AuthenticatedUser {
  id: string;
  email: string;
  fullName: string;
  role: UserRole;
  avatarUrl: string | null;
}

export async function getCurrentSessionUser(): Promise<AuthenticatedUser | null> {
  await connection();

  const session = await getSession();
  if (!session) {
    return null;
  }

  const user = await prisma.user.findUnique({
    where: { id: session.userId },
    select: {
      id: true,
      email: true,
      fullName: true,
      role: true,
      avatarUrl: true,
      status: true,
    },
  });

  if (!user || user.status !== "ACTIVE") {
    return null;
  }

  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    avatarUrl: user.avatarUrl,
  };
}

export async function requireSessionUser(): Promise<AuthenticatedUser> {
  const user = await getCurrentSessionUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}

export async function requireProjectMembership(
  user: AuthenticatedUser,
  projectId: string,
  requiredPermission: Permission = "project:view"
): Promise<{ projectRole: ProjectMemberRole | null }> {
  if (user.role === "ADMIN") {
    return { projectRole: "OWNER" };
  }

  const membership = await prisma.projectMember.findUnique({
    where: {
      projectId_userId: {
        projectId,
        userId: user.id,
      },
    },
    select: { role: true },
  });

  if (
    !membership ||
    !hasProjectPermission(user.role, membership.role, requiredPermission)
  ) {
    throw new Error("Forbidden: insufficient permissions for this project.");
  }

  return { projectRole: membership.role };
}
