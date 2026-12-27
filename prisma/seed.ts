import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import pg from "pg";
import { PrismaClient } from "../lib/generated/prisma/client";
import { hashPassword } from "../lib/password";

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("DATABASE_URL is not set in .env");
}

const pool = new pg.Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const DEFAULT_SA = {
  email: "jati@gmail.com",
  fullName: "Jati Sri Pamungkas",
  avatarUrl: "/images/avatar-user.webp",
};

const DEFAULT_VIEWER = {
  email: "viewer@gmail.com",
  fullName: "Demo Viewer",
};

const DEFAULT_PROJECT = {
  code: "IDMS",
  name: "Inventory & Dealer Management System",
  slug: "idms",
  description:
    "Active project workspace ready for real FD/TD PDF uploads and Markdown SSOT.",
};

async function main() {
  const devPassword = process.env.SEED_DEFAULT_PASSWORD ?? "Centrion!2026";
  const forceResetPassword = Boolean(process.env.SEED_DEFAULT_PASSWORD);

  const existingSa = await prisma.user.findUnique({
    where: { email: DEFAULT_SA.email },
    select: { passwordHash: true },
  });

  const saUser = await prisma.user.upsert({
    where: { email: DEFAULT_SA.email },
    update: {
      fullName: DEFAULT_SA.fullName,
      role: "SA",
      avatarUrl: DEFAULT_SA.avatarUrl,
      status: "ACTIVE",
      ...(forceResetPassword ||
      !existingSa ||
      !existingSa.passwordHash.startsWith("scrypt:")
        ? { passwordHash: hashPassword(devPassword) }
        : {}),
    },
    create: {
      email: DEFAULT_SA.email,
      passwordHash: hashPassword(devPassword),
      fullName: DEFAULT_SA.fullName,
      role: "SA",
      avatarUrl: DEFAULT_SA.avatarUrl,
      status: "ACTIVE",
    },
  });

  const existingViewer = await prisma.user.findUnique({
    where: { email: DEFAULT_VIEWER.email },
    select: { passwordHash: true },
  });

  const viewerUser = await prisma.user.upsert({
    where: { email: DEFAULT_VIEWER.email },
    update: {
      fullName: DEFAULT_VIEWER.fullName,
      role: "VIEWER",
      status: "ACTIVE",
      ...(forceResetPassword ||
      !existingViewer ||
      !existingViewer.passwordHash.startsWith("scrypt:")
        ? { passwordHash: hashPassword(devPassword) }
        : {}),
    },
    create: {
      email: DEFAULT_VIEWER.email,
      passwordHash: hashPassword(devPassword),
      fullName: DEFAULT_VIEWER.fullName,
      role: "VIEWER",
      status: "ACTIVE",
    },
  });

  const project = await prisma.project.upsert({
    where: { code: DEFAULT_PROJECT.code },
    update: {
      name: DEFAULT_PROJECT.name,
      slug: DEFAULT_PROJECT.slug,
      status: "ACTIVE",
    },
    create: {
      code: DEFAULT_PROJECT.code,
      name: DEFAULT_PROJECT.name,
      slug: DEFAULT_PROJECT.slug,
      description: DEFAULT_PROJECT.description,
      status: "ACTIVE",
      createdById: saUser.id,
    },
  });

  await prisma.projectMember.upsert({
    where: {
      projectId_userId: {
        projectId: project.id,
        userId: saUser.id,
      },
    },
    update: { role: "SA" },
    create: {
      projectId: project.id,
      userId: saUser.id,
      role: "SA",
    },
  });

  await prisma.projectMember.upsert({
    where: {
      projectId_userId: {
        projectId: project.id,
        userId: viewerUser.id,
      },
    },
    update: { role: "VIEWER" },
    create: {
      projectId: project.id,
      userId: viewerUser.id,
      role: "VIEWER",
      invitedById: saUser.id,
    },
  });

  console.log(
    `Bootstrap seed complete: sa=${saUser.email}, viewer=${viewerUser.email}, project=${project.code} (zero mock documents/specs).`
  );
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
