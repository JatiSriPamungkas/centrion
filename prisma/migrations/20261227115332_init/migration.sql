-- CreateEnum
CREATE TYPE "UserRole" AS ENUM ('ADMIN', 'SA', 'PM', 'DEVELOPER', 'QA', 'VIEWER');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'INVITED', 'DISABLED');

-- CreateEnum
CREATE TYPE "ProjectStatus" AS ENUM ('ACTIVE', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ProjectMemberRole" AS ENUM ('OWNER', 'SA', 'PM', 'DEVELOPER', 'QA', 'VIEWER');

-- CreateEnum
CREATE TYPE "EnvironmentKind" AS ENUM ('DEVELOPMENT', 'STAGING', 'PRODUCTION');

-- CreateEnum
CREATE TYPE "DocumentKind" AS ENUM ('FD', 'TD');

-- CreateEnum
CREATE TYPE "DocumentStatus" AS ENUM ('DRAFT', 'READY', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ConversionStatus" AS ENUM ('PENDING', 'PROCESSING', 'SUCCEEDED', 'FAILED');

-- CreateEnum
CREATE TYPE "AiTargetType" AS ENUM ('SUMMARY', 'BUSINESS_RULES', 'API_SPEC', 'DIFF', 'PDF_TO_MD');

-- CreateEnum
CREATE TYPE "AiRunStatus" AS ENUM ('PENDING', 'RUNNING', 'SUCCEEDED', 'FAILED');

-- CreateEnum
CREATE TYPE "HttpMethod" AS ENUM ('GET', 'POST', 'PUT', 'PATCH', 'DELETE');

-- CreateEnum
CREATE TYPE "ChangeTag" AS ENUM ('NONE', 'NEW', 'BREAKING');

-- CreateEnum
CREATE TYPE "EndpointFieldLocation" AS ENUM ('HEADER', 'QUERY', 'BODY');

-- CreateEnum
CREATE TYPE "DiffStatus" AS ENUM ('ADDED', 'MODIFIED', 'BREAKING', 'UNCHANGED');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "email" VARCHAR(255) NOT NULL,
    "password_hash" TEXT NOT NULL,
    "full_name" VARCHAR(150) NOT NULL,
    "role" "UserRole" NOT NULL DEFAULT 'VIEWER',
    "avatar_url" TEXT,
    "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
    "last_login_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "projects" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "slug" VARCHAR(100) NOT NULL,
    "description" TEXT,
    "status" "ProjectStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "projects_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_environments" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "label" VARCHAR(80) NOT NULL,
    "kind" "EnvironmentKind" NOT NULL,
    "url" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "project_environments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_members" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "role" "ProjectMemberRole" NOT NULL,
    "invited_by" UUID,
    "joined_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_members_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_invitations" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "token_hash" TEXT NOT NULL,
    "email" VARCHAR(255),
    "role" "ProjectMemberRole" NOT NULL DEFAULT 'VIEWER',
    "max_uses" INTEGER,
    "used_count" INTEGER NOT NULL DEFAULT 0,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "created_by" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_invitations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "kind" "DocumentKind" NOT NULL,
    "filename" VARCHAR(255) NOT NULL,
    "title" VARCHAR(255) NOT NULL,
    "version_label" VARCHAR(50) NOT NULL,
    "timeline_order" INTEGER NOT NULL DEFAULT 0,
    "effective_date" DATE,
    "source_pdf_name" VARCHAR(255),
    "source_pdf_key" TEXT,
    "source_pdf_size_bytes" BIGINT,
    "source_pdf_sha256" CHAR(64),
    "markdown_content" TEXT NOT NULL DEFAULT '',
    "status" "DocumentStatus" NOT NULL DEFAULT 'DRAFT',
    "conversion_status" "ConversionStatus" NOT NULL DEFAULT 'PENDING',
    "conversion_error" TEXT,
    "previous_document_id" UUID,
    "related_fd_id" UUID,
    "uploaded_by" UUID NOT NULL,
    "approved_by" UUID,
    "approved_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ai_sync_runs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "target_type" "AiTargetType" NOT NULL,
    "provider" VARCHAR(60) NOT NULL DEFAULT '9router',
    "model" VARCHAR(120),
    "status" "AiRunStatus" NOT NULL DEFAULT 'PENDING',
    "input_document_ids" JSONB NOT NULL DEFAULT '[]',
    "prompt_tokens" INTEGER,
    "completion_tokens" INTEGER,
    "error_message" TEXT,
    "triggered_by" UUID NOT NULL,
    "started_at" TIMESTAMPTZ(6),
    "finished_at" TIMESTAMPTZ(6),

    CONSTRAINT "ai_sync_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "project_summaries" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "ai_sync_run_id" UUID,
    "content_md" TEXT NOT NULL,
    "is_current" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "project_summaries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "business_rules" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "source_document_id" UUID,
    "rule_code" VARCHAR(50) NOT NULL,
    "menu" VARCHAR(120) NOT NULL,
    "description" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "is_manual_override" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "business_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "api_endpoints" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "source_document_id" UUID,
    "service_name" VARCHAR(120) NOT NULL,
    "method" "HttpMethod" NOT NULL,
    "path" VARCHAR(255) NOT NULL,
    "description" TEXT NOT NULL,
    "change_badge" "ChangeTag" NOT NULL DEFAULT 'NONE',
    "breaking_note" TEXT,
    "mock_body_json" JSONB,
    "is_manual_override" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "api_endpoints_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "api_endpoint_fields" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "endpoint_id" UUID NOT NULL,
    "location" "EndpointFieldLocation" NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "data_type" VARCHAR(80) NOT NULL,
    "is_required" BOOLEAN NOT NULL DEFAULT false,
    "description" TEXT NOT NULL,
    "example" TEXT,
    "version_history" TEXT,
    "change_tag" "ChangeTag" NOT NULL DEFAULT 'NONE',
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "api_endpoint_fields_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_comparisons" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "project_id" UUID NOT NULL,
    "kind" "DocumentKind" NOT NULL,
    "source_document_id" UUID NOT NULL,
    "target_document_id" UUID NOT NULL,
    "ai_sync_run_id" UUID,
    "added_count" INTEGER NOT NULL DEFAULT 0,
    "modified_count" INTEGER NOT NULL DEFAULT 0,
    "breaking_count" INTEGER NOT NULL DEFAULT 0,
    "unchanged_count" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "document_comparisons_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "document_diff_items" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "comparison_id" UUID NOT NULL,
    "category" VARCHAR(120) NOT NULL,
    "field_name" VARCHAR(150) NOT NULL,
    "status" "DiffStatus" NOT NULL,
    "source_value" TEXT,
    "target_value" TEXT,
    "empty_label" VARCHAR(100),
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "document_diff_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "projects_code_key" ON "projects"("code");

-- CreateIndex
CREATE UNIQUE INDEX "projects_slug_key" ON "projects"("slug");

-- CreateIndex
CREATE INDEX "project_environments_project_id_sort_order_idx" ON "project_environments"("project_id", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "project_environments_project_id_kind_label_key" ON "project_environments"("project_id", "kind", "label");

-- CreateIndex
CREATE UNIQUE INDEX "project_members_project_id_user_id_key" ON "project_members"("project_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "project_invitations_token_hash_key" ON "project_invitations"("token_hash");

-- CreateIndex
CREATE INDEX "project_invitations_project_id_expires_at_idx" ON "project_invitations"("project_id", "expires_at");

-- CreateIndex
CREATE INDEX "documents_project_id_kind_timeline_order_idx" ON "documents"("project_id", "kind", "timeline_order");

-- CreateIndex
CREATE UNIQUE INDEX "documents_project_id_filename_key" ON "documents"("project_id", "filename");

-- CreateIndex
CREATE INDEX "ai_sync_runs_project_id_target_type_started_at_idx" ON "ai_sync_runs"("project_id", "target_type", "started_at");

-- CreateIndex
CREATE INDEX "project_summaries_project_id_is_current_idx" ON "project_summaries"("project_id", "is_current");

-- CreateIndex
CREATE INDEX "business_rules_project_id_sort_order_idx" ON "business_rules"("project_id", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "business_rules_project_id_rule_code_key" ON "business_rules"("project_id", "rule_code");

-- CreateIndex
CREATE INDEX "api_endpoints_project_id_sort_order_idx" ON "api_endpoints"("project_id", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "api_endpoints_project_id_method_path_key" ON "api_endpoints"("project_id", "method", "path");

-- CreateIndex
CREATE INDEX "api_endpoint_fields_endpoint_id_location_sort_order_idx" ON "api_endpoint_fields"("endpoint_id", "location", "sort_order");

-- CreateIndex
CREATE INDEX "document_comparisons_project_id_kind_idx" ON "document_comparisons"("project_id", "kind");

-- CreateIndex
CREATE UNIQUE INDEX "document_comparisons_source_document_id_target_document_id_key" ON "document_comparisons"("source_document_id", "target_document_id");

-- CreateIndex
CREATE INDEX "document_diff_items_comparison_id_sort_order_idx" ON "document_diff_items"("comparison_id", "sort_order");

-- AddForeignKey
ALTER TABLE "projects" ADD CONSTRAINT "projects_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_environments" ADD CONSTRAINT "project_environments_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_members" ADD CONSTRAINT "project_members_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_members" ADD CONSTRAINT "project_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_members" ADD CONSTRAINT "project_members_invited_by_fkey" FOREIGN KEY ("invited_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_invitations" ADD CONSTRAINT "project_invitations_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_invitations" ADD CONSTRAINT "project_invitations_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_previous_document_id_fkey" FOREIGN KEY ("previous_document_id") REFERENCES "documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_related_fd_id_fkey" FOREIGN KEY ("related_fd_id") REFERENCES "documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_uploaded_by_fkey" FOREIGN KEY ("uploaded_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "documents" ADD CONSTRAINT "documents_approved_by_fkey" FOREIGN KEY ("approved_by") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_sync_runs" ADD CONSTRAINT "ai_sync_runs_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ai_sync_runs" ADD CONSTRAINT "ai_sync_runs_triggered_by_fkey" FOREIGN KEY ("triggered_by") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_summaries" ADD CONSTRAINT "project_summaries_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "project_summaries" ADD CONSTRAINT "project_summaries_ai_sync_run_id_fkey" FOREIGN KEY ("ai_sync_run_id") REFERENCES "ai_sync_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_rules" ADD CONSTRAINT "business_rules_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "business_rules" ADD CONSTRAINT "business_rules_source_document_id_fkey" FOREIGN KEY ("source_document_id") REFERENCES "documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "api_endpoints" ADD CONSTRAINT "api_endpoints_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "api_endpoints" ADD CONSTRAINT "api_endpoints_source_document_id_fkey" FOREIGN KEY ("source_document_id") REFERENCES "documents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "api_endpoint_fields" ADD CONSTRAINT "api_endpoint_fields_endpoint_id_fkey" FOREIGN KEY ("endpoint_id") REFERENCES "api_endpoints"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_comparisons" ADD CONSTRAINT "document_comparisons_project_id_fkey" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_comparisons" ADD CONSTRAINT "document_comparisons_source_document_id_fkey" FOREIGN KEY ("source_document_id") REFERENCES "documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_comparisons" ADD CONSTRAINT "document_comparisons_target_document_id_fkey" FOREIGN KEY ("target_document_id") REFERENCES "documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_comparisons" ADD CONSTRAINT "document_comparisons_ai_sync_run_id_fkey" FOREIGN KEY ("ai_sync_run_id") REFERENCES "ai_sync_runs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "document_diff_items" ADD CONSTRAINT "document_diff_items_comparison_id_fkey" FOREIGN KEY ("comparison_id") REFERENCES "document_comparisons"("id") ON DELETE CASCADE ON UPDATE CASCADE;
