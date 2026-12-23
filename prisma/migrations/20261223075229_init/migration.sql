-- CreateEnum
CREATE TYPE "RoleKey" AS ENUM ('SUPER_ADMIN', 'SALES_MANAGER', 'SALES_EXECUTIVE', 'VIEWER');

-- CreateEnum
CREATE TYPE "LeadStatus" AS ENUM ('NEW', 'CONTACTED', 'QUALIFIED', 'UNQUALIFIED', 'CONVERTED');

-- CreateEnum
CREATE TYPE "LeadSource" AS ENUM ('WEBSITE', 'REFERRAL', 'COLD_CALL', 'SOCIAL_MEDIA', 'EMAIL_CAMPAIGN', 'EVENT', 'PARTNER', 'OTHER');

-- CreateEnum
CREATE TYPE "StageKey" AS ENUM ('NEW', 'QUALIFIED', 'PROPOSAL', 'WON', 'LOST');

-- CreateEnum
CREATE TYPE "ActivityType" AS ENUM ('CALL', 'MEETING', 'NOTE');

-- CreateEnum
CREATE TYPE "TaskPriority" AS ENUM ('LOW', 'MEDIUM', 'HIGH', 'URGENT');

-- CreateEnum
CREATE TYPE "TaskStatus" AS ENUM ('TODO', 'IN_PROGRESS', 'DONE');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('LEAD_ASSIGNED', 'TASK_ASSIGNED', 'DEAL_STAGE_CHANGED', 'SYSTEM');

-- CreateEnum
CREATE TYPE "AuditOutcome" AS ENUM ('SUCCESS', 'DENIED', 'FAILURE');

-- CreateTable
CREATE TABLE "roles" (
    "id" UUID NOT NULL,
    "key" "RoleKey" NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "description" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions" (
    "id" UUID NOT NULL,
    "resource" VARCHAR(50) NOT NULL,
    "action" VARCHAR(50) NOT NULL,
    "description" TEXT,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "role_id" UUID NOT NULL,
    "permission_id" UUID NOT NULL,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role_id","permission_id")
);

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "email" VARCHAR(255) NOT NULL,
    "email_normalized" VARCHAR(255) NOT NULL,
    "password_hash" TEXT NOT NULL,
    "role_id" UUID NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "must_change_password" BOOLEAN NOT NULL DEFAULT false,
    "session_version" INTEGER NOT NULL DEFAULT 1,
    "last_login_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),
    "deleted_by_id" UUID,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "user_id" UUID NOT NULL,
    "session_version" INTEGER NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "last_seen_at" TIMESTAMPTZ(6) NOT NULL,
    "revoked_at" TIMESTAMPTZ(6),
    "ip_address" VARCHAR(64),
    "user_agent" VARCHAR(255),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "rate_limit_buckets" (
    "key" VARCHAR(200) NOT NULL,
    "count" INTEGER NOT NULL,
    "reset_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "rate_limit_buckets_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "companies" (
    "id" UUID NOT NULL,
    "name" VARCHAR(180) NOT NULL,
    "name_normalized" VARCHAR(180) NOT NULL,
    "domain" VARCHAR(255),
    "industry" VARCHAR(100),
    "website" VARCHAR(255),
    "phone" VARCHAR(40),
    "phone_normalized" VARCHAR(40),
    "address" TEXT,
    "city" VARCHAR(100),
    "state" VARCHAR(100),
    "postal_code" VARCHAR(20),
    "owner_id" UUID NOT NULL,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),
    "deleted_by_id" UUID,

    CONSTRAINT "companies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "contacts" (
    "id" UUID NOT NULL,
    "first_name" VARCHAR(100) NOT NULL,
    "last_name" VARCHAR(100),
    "full_name" VARCHAR(200) NOT NULL,
    "email" VARCHAR(255),
    "email_normalized" VARCHAR(255),
    "phone" VARCHAR(40),
    "phone_normalized" VARCHAR(40),
    "job_title" VARCHAR(120),
    "company_id" UUID,
    "owner_id" UUID NOT NULL,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),
    "deleted_by_id" UUID,

    CONSTRAINT "contacts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leads" (
    "id" UUID NOT NULL,
    "first_name" VARCHAR(100) NOT NULL,
    "last_name" VARCHAR(100),
    "full_name" VARCHAR(200) NOT NULL,
    "company_name" VARCHAR(180),
    "email" VARCHAR(255),
    "email_normalized" VARCHAR(255),
    "phone" VARCHAR(40),
    "phone_normalized" VARCHAR(40),
    "source" "LeadSource" NOT NULL DEFAULT 'OTHER',
    "status" "LeadStatus" NOT NULL DEFAULT 'NEW',
    "notes" TEXT,
    "owner_id" UUID NOT NULL,
    "created_by_id" UUID NOT NULL,
    "converted_at" TIMESTAMPTZ(6),
    "converted_by_id" UUID,
    "converted_company_id" UUID,
    "converted_contact_id" UUID,
    "converted_deal_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),
    "deleted_by_id" UUID,

    CONSTRAINT "leads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pipeline_stages" (
    "id" UUID NOT NULL,
    "key" "StageKey" NOT NULL,
    "name" VARCHAR(60) NOT NULL,
    "sort_order" INTEGER NOT NULL,
    "is_closed" BOOLEAN NOT NULL,
    "is_won" BOOLEAN NOT NULL,
    "is_lost" BOOLEAN NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "pipeline_stages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "deals" (
    "id" UUID NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "value_paise" BIGINT NOT NULL,
    "currency" CHAR(3) NOT NULL DEFAULT 'INR',
    "stage_id" UUID NOT NULL,
    "stage_position" INTEGER NOT NULL DEFAULT 0,
    "expected_close_date" DATE,
    "closed_at" TIMESTAMPTZ(6),
    "lost_reason" TEXT,
    "company_id" UUID,
    "contact_id" UUID,
    "source_lead_id" UUID,
    "owner_id" UUID NOT NULL,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),
    "deleted_by_id" UUID,

    CONSTRAINT "deals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "activities" (
    "id" UUID NOT NULL,
    "type" "ActivityType" NOT NULL,
    "subject" VARCHAR(180) NOT NULL,
    "body" TEXT,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL,
    "follow_up_at" TIMESTAMPTZ(6),
    "lead_id" UUID,
    "company_id" UUID,
    "contact_id" UUID,
    "deal_id" UUID,
    "owner_id" UUID NOT NULL,
    "created_by_id" UUID NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),
    "deleted_by_id" UUID,

    CONSTRAINT "activities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tasks" (
    "id" UUID NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "description" TEXT,
    "due_at" TIMESTAMPTZ(6),
    "priority" "TaskPriority" NOT NULL DEFAULT 'MEDIUM',
    "status" "TaskStatus" NOT NULL DEFAULT 'TODO',
    "completed_at" TIMESTAMPTZ(6),
    "assignee_id" UUID NOT NULL,
    "created_by_id" UUID NOT NULL,
    "source_activity_id" UUID,
    "lead_id" UUID,
    "company_id" UUID,
    "contact_id" UUID,
    "deal_id" UUID,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,
    "deleted_at" TIMESTAMPTZ(6),
    "deleted_by_id" UUID,

    CONSTRAINT "tasks_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" UUID NOT NULL,
    "recipient_id" UUID NOT NULL,
    "type" "NotificationType" NOT NULL,
    "title" VARCHAR(180) NOT NULL,
    "body" TEXT,
    "entity_type" VARCHAR(40),
    "entity_id" UUID,
    "read_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" UUID NOT NULL,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor_id" UUID,
    "actor_email" VARCHAR(255),
    "actor_role" VARCHAR(40),
    "action" VARCHAR(80) NOT NULL,
    "outcome" "AuditOutcome" NOT NULL,
    "entity_type" VARCHAR(50),
    "entity_id" UUID,
    "ip_address" VARCHAR(64),
    "user_agent" VARCHAR(255),
    "metadata" JSONB,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "roles_key_key" ON "roles"("key");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_resource_action_key" ON "permissions"("resource", "action");

-- CreateIndex
CREATE INDEX "users_role_id_is_active_idx" ON "users"("role_id", "is_active");

-- CreateIndex
CREATE INDEX "users_is_active_deleted_at_idx" ON "users"("is_active", "deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");

-- CreateIndex
CREATE INDEX "sessions_user_id_revoked_at_idx" ON "sessions"("user_id", "revoked_at");

-- CreateIndex
CREATE INDEX "sessions_expires_at_idx" ON "sessions"("expires_at");

-- CreateIndex
CREATE INDEX "rate_limit_buckets_reset_at_idx" ON "rate_limit_buckets"("reset_at");

-- CreateIndex
CREATE INDEX "companies_owner_id_deleted_at_created_at_idx" ON "companies"("owner_id", "deleted_at", "created_at" DESC);

-- CreateIndex
CREATE INDEX "companies_deleted_at_name_normalized_idx" ON "companies"("deleted_at", "name_normalized");

-- CreateIndex
CREATE INDEX "companies_domain_idx" ON "companies"("domain");

-- CreateIndex
CREATE INDEX "contacts_owner_id_deleted_at_created_at_idx" ON "contacts"("owner_id", "deleted_at", "created_at" DESC);

-- CreateIndex
CREATE INDEX "contacts_company_id_deleted_at_idx" ON "contacts"("company_id", "deleted_at");

-- CreateIndex
CREATE INDEX "contacts_email_normalized_idx" ON "contacts"("email_normalized");

-- CreateIndex
CREATE INDEX "contacts_phone_normalized_idx" ON "contacts"("phone_normalized");

-- CreateIndex
CREATE UNIQUE INDEX "leads_converted_deal_id_key" ON "leads"("converted_deal_id");

-- CreateIndex
CREATE INDEX "leads_deleted_at_status_owner_id_created_at_idx" ON "leads"("deleted_at", "status", "owner_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "leads_deleted_at_owner_id_created_at_idx" ON "leads"("deleted_at", "owner_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "leads_deleted_at_source_created_at_idx" ON "leads"("deleted_at", "source", "created_at");

-- CreateIndex
CREATE INDEX "leads_email_normalized_idx" ON "leads"("email_normalized");

-- CreateIndex
CREATE INDEX "leads_phone_normalized_idx" ON "leads"("phone_normalized");

-- CreateIndex
CREATE UNIQUE INDEX "pipeline_stages_key_key" ON "pipeline_stages"("key");

-- CreateIndex
CREATE UNIQUE INDEX "pipeline_stages_sort_order_key" ON "pipeline_stages"("sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "deals_source_lead_id_key" ON "deals"("source_lead_id");

-- CreateIndex
CREATE INDEX "deals_deleted_at_stage_id_owner_id_created_at_idx" ON "deals"("deleted_at", "stage_id", "owner_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "deals_deleted_at_stage_id_expected_close_date_idx" ON "deals"("deleted_at", "stage_id", "expected_close_date");

-- CreateIndex
CREATE INDEX "deals_deleted_at_closed_at_stage_id_idx" ON "deals"("deleted_at", "closed_at", "stage_id");

-- CreateIndex
CREATE INDEX "deals_company_id_deleted_at_idx" ON "deals"("company_id", "deleted_at");

-- CreateIndex
CREATE INDEX "deals_contact_id_deleted_at_idx" ON "deals"("contact_id", "deleted_at");

-- CreateIndex
CREATE INDEX "activities_lead_id_deleted_at_occurred_at_idx" ON "activities"("lead_id", "deleted_at", "occurred_at" DESC);

-- CreateIndex
CREATE INDEX "activities_company_id_deleted_at_occurred_at_idx" ON "activities"("company_id", "deleted_at", "occurred_at" DESC);

-- CreateIndex
CREATE INDEX "activities_contact_id_deleted_at_occurred_at_idx" ON "activities"("contact_id", "deleted_at", "occurred_at" DESC);

-- CreateIndex
CREATE INDEX "activities_deal_id_deleted_at_occurred_at_idx" ON "activities"("deal_id", "deleted_at", "occurred_at" DESC);

-- CreateIndex
CREATE INDEX "activities_owner_id_deleted_at_occurred_at_idx" ON "activities"("owner_id", "deleted_at", "occurred_at" DESC);

-- CreateIndex
CREATE INDEX "tasks_deleted_at_assignee_id_status_due_at_idx" ON "tasks"("deleted_at", "assignee_id", "status", "due_at");

-- CreateIndex
CREATE INDEX "tasks_deleted_at_status_due_at_idx" ON "tasks"("deleted_at", "status", "due_at");

-- CreateIndex
CREATE INDEX "tasks_lead_id_deleted_at_idx" ON "tasks"("lead_id", "deleted_at");

-- CreateIndex
CREATE INDEX "tasks_company_id_deleted_at_idx" ON "tasks"("company_id", "deleted_at");

-- CreateIndex
CREATE INDEX "tasks_contact_id_deleted_at_idx" ON "tasks"("contact_id", "deleted_at");

-- CreateIndex
CREATE INDEX "tasks_deal_id_deleted_at_idx" ON "tasks"("deal_id", "deleted_at");

-- CreateIndex
CREATE INDEX "notifications_recipient_id_read_at_created_at_idx" ON "notifications"("recipient_id", "read_at", "created_at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_occurred_at_idx" ON "audit_logs"("occurred_at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_actor_id_occurred_at_idx" ON "audit_logs"("actor_id", "occurred_at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_entity_type_entity_id_occurred_at_idx" ON "audit_logs"("entity_type", "entity_id", "occurred_at" DESC);

-- CreateIndex
CREATE INDEX "audit_logs_action_outcome_occurred_at_idx" ON "audit_logs"("action", "outcome", "occurred_at" DESC);

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "companies" ADD CONSTRAINT "companies_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "companies" ADD CONSTRAINT "companies_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "contacts" ADD CONSTRAINT "contacts_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_converted_by_id_fkey" FOREIGN KEY ("converted_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_converted_company_id_fkey" FOREIGN KEY ("converted_company_id") REFERENCES "companies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_converted_contact_id_fkey" FOREIGN KEY ("converted_contact_id") REFERENCES "contacts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leads" ADD CONSTRAINT "leads_converted_deal_id_fkey" FOREIGN KEY ("converted_deal_id") REFERENCES "deals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_stage_id_fkey" FOREIGN KEY ("stage_id") REFERENCES "pipeline_stages"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "contacts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_source_lead_id_fkey" FOREIGN KEY ("source_lead_id") REFERENCES "leads"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "deals" ADD CONSTRAINT "deals_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activities" ADD CONSTRAINT "activities_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activities" ADD CONSTRAINT "activities_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activities" ADD CONSTRAINT "activities_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "contacts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activities" ADD CONSTRAINT "activities_deal_id_fkey" FOREIGN KEY ("deal_id") REFERENCES "deals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activities" ADD CONSTRAINT "activities_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "activities" ADD CONSTRAINT "activities_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_source_activity_id_fkey" FOREIGN KEY ("source_activity_id") REFERENCES "activities"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_lead_id_fkey" FOREIGN KEY ("lead_id") REFERENCES "leads"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_contact_id_fkey" FOREIGN KEY ("contact_id") REFERENCES "contacts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "tasks" ADD CONSTRAINT "tasks_deal_id_fkey" FOREIGN KEY ("deal_id") REFERENCES "deals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_recipient_id_fkey" FOREIGN KEY ("recipient_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- =============================================================================
-- Additional PostgreSQL constraints, partial unique indexes, trigram search
-- indexes, and append-only audit_logs trigger.
-- Appended to the initial Prisma migration once PostgreSQL is initialized.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- 1. Soft-delete-aware unique email for active/non-deleted users
CREATE UNIQUE INDEX IF NOT EXISTS "users_email_normalized_active_uidx"
  ON "users" ("email_normalized")
  WHERE "deleted_at" IS NULL;

-- 2. Per-owner partial uniqueness on active contacts (prevents hidden record leaks & conversion collisions)
CREATE UNIQUE INDEX IF NOT EXISTS "contacts_owner_email_active_uidx"
  ON "contacts" ("owner_id", "email_normalized")
  WHERE "deleted_at" IS NULL AND "email_normalized" IS NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS "contacts_owner_phone_active_uidx"
  ON "contacts" ("owner_id", "phone_normalized")
  WHERE "deleted_at" IS NULL AND "phone_normalized" IS NOT NULL;

-- 3. Partial lookup indexes on active leads for duplicate checks
CREATE INDEX IF NOT EXISTS "leads_email_normalized_active_idx"
  ON "leads" ("email_normalized")
  WHERE "deleted_at" IS NULL AND "email_normalized" IS NOT NULL;

CREATE INDEX IF NOT EXISTS "leads_phone_normalized_active_idx"
  ON "leads" ("phone_normalized")
  WHERE "deleted_at" IS NULL AND "phone_normalized" IS NOT NULL;

-- 4. Trigram GIN indexes for fast case-insensitive search at 10k/2k/50k scale
CREATE INDEX IF NOT EXISTS "leads_full_name_trgm_idx" ON "leads" USING GIN ("full_name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "leads_company_name_trgm_idx" ON "leads" USING GIN ("company_name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "leads_email_norm_trgm_idx" ON "leads" USING GIN ("email_normalized" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "companies_name_trgm_idx" ON "companies" USING GIN ("name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "contacts_full_name_trgm_idx" ON "contacts" USING GIN ("full_name" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "contacts_email_norm_trgm_idx" ON "contacts" USING GIN ("email_normalized" gin_trgm_ops);
CREATE INDEX IF NOT EXISTS "deals_title_trgm_idx" ON "deals" USING GIN ("title" gin_trgm_ops);

-- 5. Domain integrity CHECK constraints
ALTER TABLE "deals"
  ADD CONSTRAINT "deals_value_paise_non_negative"
  CHECK ("value_paise" >= 0);

ALTER TABLE "activities"
  ADD CONSTRAINT "activities_must_link_entity"
  CHECK (
    "lead_id" IS NOT NULL
    OR "company_id" IS NOT NULL
    OR "contact_id" IS NOT NULL
    OR "deal_id" IS NOT NULL
  );

-- 6. Append-only enforcement for audit_logs
CREATE OR REPLACE FUNCTION prevent_audit_log_modification()
RETURNS TRIGGER AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only: % operations are forbidden', TG_OP;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS "audit_logs_immutable_trigger" ON "audit_logs";

CREATE TRIGGER "audit_logs_immutable_trigger"
  BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW
  EXECUTE FUNCTION prevent_audit_log_modification();

