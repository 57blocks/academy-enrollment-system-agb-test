-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "Role" AS ENUM ('student', 'secretary');

-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('active', 'inactive');

-- CreateEnum
CREATE TYPE "CycleStatus" AS ENUM ('draft_setup', 'open_for_applications', 'closed', 'decision_processing', 'results_published');

-- CreateEnum
CREATE TYPE "ReviewStatus" AS ENUM ('complete', 'needs_secretary_review');

-- CreateEnum
CREATE TYPE "ApplicationStatus" AS ENUM ('submitted', 'canceled', 'enrolled', 'rejected');

-- CreateEnum
CREATE TYPE "ResultReason" AS ENUM ('enrolled', 'prerequisite_not_completed', 'no_seats_rank_too_low');

-- CreateEnum
CREATE TYPE "DecisionRunStatus" AS ENUM ('processing', 'completed_unpublished', 'failed', 'overwritten', 'published');

-- CreateEnum
CREATE TYPE "AuditAction" AS ENUM ('seat_capacity_changed', 'prerequisites_changed', 'completed_credits_changed', 'grade_average_changed', 'application_canceled', 'application_submitted', 'decision_run', 'decision_rerun', 'results_published');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "role" "Role" NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "account_status" "AccountStatus" NOT NULL DEFAULT 'active',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "disciplines" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "code_key" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "credit_value" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "disciplines_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "discipline_prerequisites" (
    "discipline_id" TEXT NOT NULL,
    "prerequisite_id" TEXT NOT NULL,

    CONSTRAINT "discipline_prerequisites_pkey" PRIMARY KEY ("discipline_id","prerequisite_id")
);

-- CreateTable
CREATE TABLE "offerings" (
    "id" TEXT NOT NULL,
    "discipline_id" TEXT NOT NULL,
    "academic_period" TEXT NOT NULL,
    "section_code" TEXT NOT NULL,
    "seat_capacity" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "offerings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enrollment_cycles" (
    "id" TEXT NOT NULL,
    "cycle_number" INTEGER NOT NULL,
    "academic_period" TEXT NOT NULL,
    "application_start_at" TIMESTAMP(3) NOT NULL,
    "application_end_at" TIMESTAMP(3) NOT NULL,
    "decision_action_date" TIMESTAMP(3),
    "status" "CycleStatus" NOT NULL DEFAULT 'draft_setup',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "enrollment_cycles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "academic_profiles" (
    "student_id" TEXT NOT NULL,
    "completed_credits" INTEGER,
    "grade_average" DECIMAL(4,2),
    "review_status" "ReviewStatus" NOT NULL DEFAULT 'needs_secretary_review',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "academic_profiles_pkey" PRIMARY KEY ("student_id")
);

-- CreateTable
CREATE TABLE "academic_profile_disciplines" (
    "student_id" TEXT NOT NULL,
    "discipline_id" TEXT NOT NULL,

    CONSTRAINT "academic_profile_disciplines_pkey" PRIMARY KEY ("student_id","discipline_id")
);

-- CreateTable
CREATE TABLE "applications" (
    "id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "offering_id" TEXT NOT NULL,
    "cycle_id" TEXT NOT NULL,
    "submitted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "ApplicationStatus" NOT NULL DEFAULT 'submitted',
    "reason" "ResultReason",
    "canceled_at" TIMESTAMP(3),

    CONSTRAINT "applications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "decision_runs" (
    "id" TEXT NOT NULL,
    "cycle_id" TEXT NOT NULL,
    "status" "DecisionRunStatus" NOT NULL DEFAULT 'processing',
    "is_rerun" BOOLEAN NOT NULL DEFAULT false,
    "triggered_by_id" TEXT NOT NULL,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completed_at" TIMESTAMP(3),
    "failure_message" TEXT,

    CONSTRAINT "decision_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "enrollment_results" (
    "id" TEXT NOT NULL,
    "decision_run_id" TEXT NOT NULL,
    "application_id" TEXT NOT NULL,
    "student_id" TEXT NOT NULL,
    "offering_id" TEXT NOT NULL,
    "decision" TEXT NOT NULL,
    "reason" "ResultReason" NOT NULL,
    "rank_position" INTEGER,
    "priority_completed_credits" INTEGER NOT NULL,
    "priority_grade_average" DECIMAL(4,2) NOT NULL,
    "published_at" TIMESTAMP(3),

    CONSTRAINT "enrollment_results_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_log_entries" (
    "id" TEXT NOT NULL,
    "timestamp" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "actor_user_id" TEXT NOT NULL,
    "action_type" "AuditAction" NOT NULL,
    "object_type" TEXT NOT NULL,
    "object_id" TEXT NOT NULL,
    "before_value" JSONB,
    "after_value" JSONB,
    "summary" TEXT NOT NULL,

    CONSTRAINT "audit_log_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "edit_locks" (
    "id" TEXT NOT NULL DEFAULT 'global',
    "decision_run_id" TEXT NOT NULL,
    "acquired_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "edit_locks_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "disciplines_code_key_key" ON "disciplines"("code_key");

-- CreateIndex
CREATE INDEX "offerings_academic_period_idx" ON "offerings"("academic_period");

-- CreateIndex
CREATE UNIQUE INDEX "offerings_discipline_id_academic_period_section_code_key" ON "offerings"("discipline_id", "academic_period", "section_code");

-- CreateIndex
CREATE UNIQUE INDEX "enrollment_cycles_academic_period_cycle_number_key" ON "enrollment_cycles"("academic_period", "cycle_number");

-- CreateIndex
CREATE INDEX "ix_applications_student_submitted" ON "applications"("student_id", "submitted_at" DESC);

-- CreateIndex
CREATE INDEX "ix_applications_cycle_offering_status" ON "applications"("cycle_id", "offering_id", "status");

-- CreateIndex
CREATE INDEX "decision_runs_cycle_id_started_at_idx" ON "decision_runs"("cycle_id", "started_at" DESC);

-- CreateIndex
CREATE INDEX "ix_enrollment_results_offering_decision" ON "enrollment_results"("offering_id", "decision");

-- CreateIndex
CREATE UNIQUE INDEX "enrollment_results_decision_run_id_application_id_key" ON "enrollment_results"("decision_run_id", "application_id");

-- CreateIndex
CREATE INDEX "ix_audit_log_entries_timestamp" ON "audit_log_entries"("timestamp" DESC);

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discipline_prerequisites" ADD CONSTRAINT "discipline_prerequisites_discipline_id_fkey" FOREIGN KEY ("discipline_id") REFERENCES "disciplines"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discipline_prerequisites" ADD CONSTRAINT "discipline_prerequisites_prerequisite_id_fkey" FOREIGN KEY ("prerequisite_id") REFERENCES "disciplines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "offerings" ADD CONSTRAINT "offerings_discipline_id_fkey" FOREIGN KEY ("discipline_id") REFERENCES "disciplines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academic_profiles" ADD CONSTRAINT "academic_profiles_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academic_profile_disciplines" ADD CONSTRAINT "academic_profile_disciplines_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "academic_profiles"("student_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "academic_profile_disciplines" ADD CONSTRAINT "academic_profile_disciplines_discipline_id_fkey" FOREIGN KEY ("discipline_id") REFERENCES "disciplines"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_student_id_fkey" FOREIGN KEY ("student_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_offering_id_fkey" FOREIGN KEY ("offering_id") REFERENCES "offerings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "applications" ADD CONSTRAINT "applications_cycle_id_fkey" FOREIGN KEY ("cycle_id") REFERENCES "enrollment_cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "decision_runs" ADD CONSTRAINT "decision_runs_cycle_id_fkey" FOREIGN KEY ("cycle_id") REFERENCES "enrollment_cycles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollment_results" ADD CONSTRAINT "enrollment_results_decision_run_id_fkey" FOREIGN KEY ("decision_run_id") REFERENCES "decision_runs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollment_results" ADD CONSTRAINT "enrollment_results_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "applications"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "enrollment_results" ADD CONSTRAINT "enrollment_results_offering_id_fkey" FOREIGN KEY ("offering_id") REFERENCES "offerings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- Partial unique indexes Prisma cannot express (DEC-009, DEC-010). Keep them when regenerating migrations.
CREATE UNIQUE INDEX "ux_applications_active" ON "applications" ("student_id", "offering_id", "cycle_id") WHERE "status" = 'submitted';
CREATE UNIQUE INDEX "ux_decision_runs_processing" ON "decision_runs" ((true)) WHERE "status" = 'processing';
