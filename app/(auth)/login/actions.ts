"use server";

import { redirect } from "next/navigation";
import { verifyPassword } from "@/lib/password";
import { prisma } from "@/lib/prisma";
import { createSessionCookie, destroySessionCookie } from "@/lib/session";

export interface LoginActionState {
  error: string | null;
}

function getSafeRedirectPath(rawNext: FormDataEntryValue | null): string {
  if (typeof rawNext !== "string") return "/dashboard";
  if (!rawNext.startsWith("/") || rawNext.startsWith("//")) {
    return "/dashboard";
  }
  if (rawNext.startsWith("/login")) {
    return "/dashboard";
  }
  return rawNext;
}

export async function loginAction(
  _prevState: LoginActionState,
  formData: FormData
): Promise<LoginActionState> {
  const rawEmail = formData.get("email");
  const rawPassword = formData.get("password");
  const nextPath = getSafeRedirectPath(formData.get("next"));

  const email = typeof rawEmail === "string" ? rawEmail.trim().toLowerCase() : "";
  const password = typeof rawPassword === "string" ? rawPassword : "";

  if (!email || !password) {
    return { error: "Email dan password wajib diisi." };
  }

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailPattern.test(email)) {
    return { error: "Format email tidak valid." };
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      role: true,
      status: true,
      passwordHash: true,
    },
  });

  if (!user || user.status !== "ACTIVE") {
    return { error: "Email atau password salah." };
  }

  const isPasswordValid = verifyPassword(password, user.passwordHash);
  if (!isPasswordValid) {
    return { error: "Email atau password salah." };
  }

  await prisma.user.update({
    where: { id: user.id },
    data: { lastLoginAt: new Date() },
  });

  await createSessionCookie({
    userId: user.id,
    email: user.email,
    role: user.role,
  });

  redirect(nextPath);
}

export async function logoutAction(): Promise<void> {
  await destroySessionCookie();
  redirect("/login");
}
