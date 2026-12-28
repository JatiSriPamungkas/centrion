-- CreateEnum
CREATE TYPE "DocumentRevisionMode" AS ENUM ('BASELINE', 'INCREMENTAL');

-- CreateEnum
CREATE TYPE "RequirementBucket" AS ENUM ('SUMMARY', 'DETAIL', 'GENERAL');

-- CreateEnum
CREATE TYPE "RequirementStatus" AS ENUM ('ACTIVE', 'DEPRECATED');

-- CreateEnum
CREATE TYPE "RequirementChangeType" AS ENUM ('ADDED', 'MODIFIED', 'DEPRECATED');

-- AlterTable
ALTER TABLE "documents" ADD COLUMN     "revision_mode" "DocumentRevisionMode" NOT NULL DEFAULT 'INCREMENTAL';

-- CreateTable
CREATE TABLE "ssot_requirements" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "kind" "DocumentKind" NOT NULL,
    "ssot_code" VARCHAR(32) NOT NULL,
    "bucket" "RequirementBucket" NOT NULL DEFAULT 'GENERAL',
    "category" VARCHAR(120) NOT NULL,
    "title" VARCHAR(150) NOT NULL,
    "content" TEXT NOT NULL,
    "status" "RequirementStatus" NOT NULL DEFAULT 'ACTIVE',
    "first_document_id" UUID,
    "last_document_id" UUID,
    "last_source_ref" VARCHAR(60) NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ssot_requirements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ssot_requirement_revisions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "kind" "DocumentKind" NOT NULL,
    "requirement_id" UUID NOT NULL,
    "document_id" UUID NOT NULL,
    "ssot_code" VARCHAR(32) NOT NULL,
    "bucket" "RequirementBucket" NOT NULL,
    "category" VARCHAR(120) NOT NULL,
    "title" VARCHAR(150) NOT NULL,
    "source_ref" VARCHAR(60) NOT NULL,
    "change_type" "RequirementChangeType" NOT NULL,
    "prev_content" TEXT,
    "next_content" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ssot_requirement_revisions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ssot_requirements_project_id_kind_status_sort_order_idx" ON "ssot_requirements"("project_id", "kind", "status", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "ssot_requirements_project_id_kind_ssot_code_key" ON "ssot_requirements"("project_id", "kind", "ssot_code");

-- CreateIndex
CREATE INDEX "ssot_requirement_revisions_project_id_kind_document_id_idx" ON "ssot_requirement_revisions"("project_id", "kind", "document_id");

-- CreateIndex
CREATE INDEX "ssot_requirement_revisions_requirement_id_created_at_idx" ON "ssot_requirement_revisions"("requirement_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "ssot_requirement_revisions_document_id_requirement_id_key" ON "ssot_requirement_revisions"("document_id", "requirement_id");

-- AddForeignKey
ALTER TABLE "ssot_requirements" ADD CONSTRAINT "ssot_requirements_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ssot_requirements" ADD CONSTRAINT "ssot_requirements_first_document_id_fkey" FOREIGN KEY ("first_document_id") REFERENCES "documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ssot_requirements" ADD CONSTRAINT "ssot_requirements_last_document_id_fkey" FOREIGN KEY ("last_document_id") REFERENCES "documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ssot_requirement_revisions" ADD CONSTRAINT "ssot_requirement_revisions_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ssot_requirement_revisions" ADD CONSTRAINT "ssot_requirement_revisions_requirement_id_fkey" FOREIGN KEY ("requirement_id") REFERENCES "ssot_requirements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ssot_requirement_revisions" ADD CONSTRAINT "ssot_requirement_revisions_document_id_fkey" FOREIGN KEY ("document_id") REFERENCES "documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;
