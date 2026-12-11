-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('PENDING', 'ACTIVE', 'REJECTED', 'SUSPENDED', 'WITHDRAWN', 'GRADUATED');

-- CreateEnum
CREATE TYPE "ElectionCategory" AS ENUM ('STUDENT', 'STAFF');

-- CreateEnum
CREATE TYPE "ElectionStatus" AS ENUM ('DRAFT', 'ANNOUNCED', 'IN_PROGRESS', 'SUSPENDED', 'CANCELLED', 'COMPLETED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "StageCode" AS ENUM ('VOTER_LIST_VERIFICATION', 'NOMINATIONS', 'VETTING', 'CANDIDATE_PUBLICATION', 'CAMPAIGN', 'SILENT_PERIOD', 'VOTING', 'COUNTING', 'RESULTS_REVIEW', 'RESULTS_PUBLICATION', 'COMPLAINTS', 'FINALIZATION');

-- CreateEnum
CREATE TYPE "StageTransitionOutcome" AS ENUM ('SUCCEEDED', 'REJECTED');

-- CreateEnum
CREATE TYPE "NominationStatus" AS ENUM ('PENDING', 'UNDER_REVIEW', 'APPROVED', 'REJECTED', 'WITHDRAWN', 'APPEALED');

-- CreateEnum
CREATE TYPE "EndorsementStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PROCESSING', 'VERIFIED', 'FAILED', 'REVERSED', 'DISPUTED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "PaymentEventStatus" AS ENUM ('RECEIVED', 'PROCESSED', 'REJECTED');

-- CreateEnum
CREATE TYPE "EntitlementStatus" AS ENUM ('AVAILABLE', 'SUSPENDED', 'REVOKED', 'USED');

-- CreateEnum
CREATE TYPE "CredentialDeliveryChannel" AS ENUM ('EMAIL', 'SMS');

-- CreateEnum
CREATE TYPE "CredentialDeliveryStatus" AS ENUM ('PENDING', 'SENT', 'FAILED');

-- CreateEnum
CREATE TYPE "VotingSessionStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'EXPIRED', 'REVOKED');

-- CreateEnum
CREATE TYPE "ComplaintStatus" AS ENUM ('SUBMITTED', 'UNDER_REVIEW', 'AWAITING_INFORMATION', 'DECIDED', 'APPEALED', 'CLOSED');

-- CreateEnum
CREATE TYPE "ComplaintDecision" AS ENUM ('UPHELD', 'DISMISSED', 'PARTIALLY_UPHELD', 'REFERRED');

-- CreateEnum
CREATE TYPE "ResultStatus" AS ENUM ('DRAFT', 'UNDER_REVIEW', 'APPROVED', 'CERTIFIED', 'PUBLISHED', 'SUPERSEDED');

-- CreateEnum
CREATE TYPE "NotificationChannel" AS ENUM ('EMAIL', 'SMS', 'IN_APP');

-- CreateEnum
CREATE TYPE "NotificationStatus" AS ENUM ('PENDING', 'SENT', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "RosterImportStatus" AS ENUM ('PENDING', 'VALIDATING', 'READY_FOR_REVIEW', 'APPROVED', 'COMPLETED', 'FAILED', 'REJECTED');

-- CreateTable
CREATE TABLE "user_accounts" (
    "id" TEXT NOT NULL,
    "email" VARCHAR(320) NOT NULL,
    "username" VARCHAR(64),
    "password_hash" VARCHAR(255) NOT NULL,
    "status" "AccountStatus" NOT NULL DEFAULT 'PENDING',
    "email_verified_at" TIMESTAMPTZ(6),
    "approved_at" TIMESTAMPTZ(6),
    "approved_by_id" TEXT,
    "last_login_at" TIMESTAMPTZ(6),
    "failed_login_count" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "user_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_profiles" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "student_id" VARCHAR(64) NOT NULL,
    "first_name" VARCHAR(100) NOT NULL,
    "last_name" VARCHAR(100) NOT NULL,
    "other_names" VARCHAR(150),
    "phone_number" VARCHAR(32),
    "faculty_id" TEXT,
    "department_id" TEXT,
    "program" VARCHAR(150),
    "year_of_study" INTEGER,
    "academic_standing" DECIMAL(4,2),
    "institutional_status" VARCHAR(48) NOT NULL,
    "source_updated_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "student_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_profiles" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "staff_id" VARCHAR(64) NOT NULL,
    "first_name" VARCHAR(100) NOT NULL,
    "last_name" VARCHAR(100) NOT NULL,
    "other_names" VARCHAR(150),
    "phone_number" VARCHAR(32),
    "faculty_id" TEXT,
    "department_id" TEXT,
    "job_title" VARCHAR(150),
    "institutional_status" VARCHAR(48) NOT NULL,
    "source_updated_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "staff_profiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "faculties" (
    "id" TEXT NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "faculties_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "departments" (
    "id" TEXT NOT NULL,
    "faculty_id" TEXT NOT NULL,
    "code" VARCHAR(32) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "departments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" TEXT NOT NULL,
    "key" VARCHAR(64) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" VARCHAR(500),
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions" (
    "id" TEXT NOT NULL,
    "key" VARCHAR(100) NOT NULL,
    "description" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "role_id" TEXT NOT NULL,
    "permission_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role_id","permission_id")
);

-- CreateTable
CREATE TABLE "user_roles" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role_id" TEXT NOT NULL,
    "election_id" TEXT,
    "faculty_id" TEXT,
    "department_id" TEXT,
    "assigned_by_id" TEXT,
    "assigned_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ(6),

    CONSTRAINT "user_roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_sessions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "token_digest" VARCHAR(128) NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "last_seen_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "email_verification_tokens" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "token_digest" VARCHAR(128) NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "consumed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "email_verification_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_reset_tokens" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "token_digest" VARCHAR(128) NOT NULL,
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "consumed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "login_attempts" (
    "id" TEXT NOT NULL,
    "user_id" TEXT,
    "identifier_hash" VARCHAR(128) NOT NULL,
    "source_hash" VARCHAR(128),
    "succeeded" BOOLEAN NOT NULL,
    "attempted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "login_attempts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "elections" (
    "id" TEXT NOT NULL,
    "slug" VARCHAR(120) NOT NULL,
    "name" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "category" "ElectionCategory" NOT NULL,
    "academic_year" VARCHAR(32) NOT NULL,
    "term" VARCHAR(64),
    "timezone" VARCHAR(64) NOT NULL DEFAULT 'Africa/Freetown',
    "status" "ElectionStatus" NOT NULL DEFAULT 'DRAFT',
    "allow_multiple_positions_per_candidate" BOOLEAN NOT NULL DEFAULT false,
    "payment_required" BOOLEAN NOT NULL DEFAULT false,
    "payment_amount" DECIMAL(12,2),
    "payment_currency" CHAR(3),
    "payment_provider" VARCHAR(80),
    "nomination_opens_at" TIMESTAMPTZ(6),
    "nomination_closes_at" TIMESTAMPTZ(6),
    "campaign_opens_at" TIMESTAMPTZ(6),
    "campaign_closes_at" TIMESTAMPTZ(6),
    "silent_period_starts_at" TIMESTAMPTZ(6),
    "voting_opens_at" TIMESTAMPTZ(6),
    "voting_closes_at" TIMESTAMPTZ(6),
    "complaints_close_at" TIMESTAMPTZ(6),
    "configuration_frozen_at" TIMESTAMPTZ(6),
    "voting_rules" JSONB,
    "result_rules" JSONB,
    "created_by_id" TEXT NOT NULL,
    "manager_id" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "elections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "election_positions" (
    "id" TEXT NOT NULL,
    "election_id" TEXT NOT NULL,
    "code" VARCHAR(64) NOT NULL,
    "name" VARCHAR(160) NOT NULL,
    "description" TEXT,
    "selection_limit" INTEGER NOT NULL DEFAULT 1,
    "is_required" BOOLEAN NOT NULL DEFAULT true,
    "faculty_id" TEXT,
    "department_id" TEXT,
    "unopposed_rule" VARCHAR(48),
    "display_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "election_positions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "candidates" (
    "id" TEXT NOT NULL,
    "election_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "display_name" VARCHAR(200) NOT NULL,
    "biography" TEXT,
    "photo_storage_key" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "candidates_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "election_stages" (
    "id" TEXT NOT NULL,
    "election_id" TEXT NOT NULL,
    "code" "StageCode" NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "sequence" INTEGER NOT NULL,
    "opens_at" TIMESTAMPTZ(6),
    "closes_at" TIMESTAMPTZ(6),
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "election_stages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "election_stage_transitions" (
    "id" TEXT NOT NULL,
    "election_id" TEXT NOT NULL,
    "from_stage_id" TEXT,
    "to_stage_id" TEXT NOT NULL,
    "actor_id" TEXT,
    "outcome" "StageTransitionOutcome" NOT NULL,
    "reason" TEXT,
    "metadata" JSONB,
    "transitioned_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "election_stage_transitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "voter_list_snapshots" (
    "id" TEXT NOT NULL,
    "election_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "source" VARCHAR(120) NOT NULL,
    "checksum" VARCHAR(128),
    "is_frozen" BOOLEAN NOT NULL DEFAULT false,
    "imported_by_id" TEXT NOT NULL,
    "imported_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "frozen_at" TIMESTAMPTZ(6),

    CONSTRAINT "voter_list_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "voter_list_snapshot_entries" (
    "id" TEXT NOT NULL,
    "snapshot_id" TEXT NOT NULL,
    "election_id" TEXT NOT NULL,
    "user_id" TEXT,
    "institutional_id" VARCHAR(64) NOT NULL,
    "email" VARCHAR(320),
    "faculty_name" VARCHAR(160),
    "department_name" VARCHAR(160),
    "is_eligible" BOOLEAN NOT NULL DEFAULT true,
    "validation_notes" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "voter_list_snapshot_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "election_voter_eligibility" (
    "id" TEXT NOT NULL,
    "election_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "snapshot_entry_id" TEXT,
    "is_eligible" BOOLEAN NOT NULL DEFAULT true,
    "reason" VARCHAR(500),
    "checked_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "election_voter_eligibility_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "election_committee_assignments" (
    "id" TEXT NOT NULL,
    "election_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "duty" VARCHAR(100) NOT NULL,
    "conflict_note" TEXT,
    "screened_at" TIMESTAMPTZ(6),
    "is_conflicted" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "election_committee_assignments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "candidate_nominations" (
    "id" TEXT NOT NULL,
    "election_id" TEXT NOT NULL,
    "position_id" TEXT NOT NULL,
    "candidate_id" TEXT NOT NULL,
    "status" "NominationStatus" NOT NULL DEFAULT 'PENDING',
    "manifesto" TEXT,
    "declaration" JSONB,
    "academic_standing" DECIMAL(4,2),
    "reviewer_id" TEXT,
    "review_reason" TEXT,
    "reviewed_at" TIMESTAMPTZ(6),
    "appealed_at" TIMESTAMPTZ(6),
    "withdrawn_at" TIMESTAMPTZ(6),
    "submitted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "candidate_nominations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "candidate_endorsements" (
    "id" TEXT NOT NULL,
    "nomination_id" TEXT NOT NULL,
    "endorser_id" TEXT NOT NULL,
    "status" "EndorsementStatus" NOT NULL DEFAULT 'PENDING',
    "endorsed_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "candidate_endorsements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "nomination_documents" (
    "id" TEXT NOT NULL,
    "nomination_id" TEXT NOT NULL,
    "storage_key" VARCHAR(500) NOT NULL,
    "original_name" VARCHAR(255) NOT NULL,
    "media_type" VARCHAR(120) NOT NULL,
    "size_bytes" BIGINT NOT NULL,
    "checksum" VARCHAR(128),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "nomination_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_transactions" (
    "id" TEXT NOT NULL,
    "election_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "provider" VARCHAR(80) NOT NULL,
    "provider_reference" VARCHAR(200),
    "idempotency_key" VARCHAR(128) NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" CHAR(3) NOT NULL,
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "initiated_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "verified_at" TIMESTAMPTZ(6),
    "reversed_at" TIMESTAMPTZ(6),
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "payment_transactions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_events" (
    "id" TEXT NOT NULL,
    "election_id" TEXT NOT NULL,
    "transaction_id" TEXT,
    "provider" VARCHAR(80) NOT NULL,
    "provider_event_id" VARCHAR(200) NOT NULL,
    "status" "PaymentEventStatus" NOT NULL DEFAULT 'RECEIVED',
    "payload_digest" VARCHAR(128) NOT NULL,
    "received_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processed_at" TIMESTAMPTZ(6),
    "rejection_reason" VARCHAR(500),

    CONSTRAINT "payment_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "voting_entitlements" (
    "id" TEXT NOT NULL,
    "election_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "eligibility_id" TEXT NOT NULL,
    "payment_transaction_id" TEXT,
    "status" "EntitlementStatus" NOT NULL DEFAULT 'AVAILABLE',
    "granted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "suspended_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),
    "used_at" TIMESTAMPTZ(6),

    CONSTRAINT "voting_entitlements_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "voting_credentials" (
    "id" TEXT NOT NULL,
    "election_id" TEXT NOT NULL,
    "entitlement_id" TEXT NOT NULL,
    "digest" VARCHAR(128) NOT NULL,
    "delivery_channel" "CredentialDeliveryChannel" NOT NULL,
    "delivery_status" "CredentialDeliveryStatus" NOT NULL DEFAULT 'PENDING',
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "attempt_count" INTEGER NOT NULL DEFAULT 0,
    "max_attempts" INTEGER NOT NULL DEFAULT 5,
    "consumed_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),
    "delivered_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "voting_credentials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "voting_sessions" (
    "id" TEXT NOT NULL,
    "election_id" TEXT NOT NULL,
    "entitlement_id" TEXT NOT NULL,
    "token_digest" VARCHAR(128) NOT NULL,
    "status" "VotingSessionStatus" NOT NULL DEFAULT 'ACTIVE',
    "expires_at" TIMESTAMPTZ(6) NOT NULL,
    "completed_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "voting_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "voter_participation" (
    "id" TEXT NOT NULL,
    "election_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "eligibility_id" TEXT NOT NULL,
    "receipt_id" TEXT NOT NULL,
    "submitted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "voter_participation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ballots" (
    "id" TEXT NOT NULL,
    "election_id" TEXT NOT NULL,
    "idempotency_digest" VARCHAR(128) NOT NULL,
    "submitted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ballots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ballot_selections" (
    "id" TEXT NOT NULL,
    "ballot_id" TEXT NOT NULL,
    "election_id" TEXT NOT NULL,
    "position_id" TEXT NOT NULL,
    "nomination_id" TEXT,
    "is_abstention" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ballot_selections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vote_receipts" (
    "id" TEXT NOT NULL,
    "election_id" TEXT NOT NULL,
    "reference_digest" VARCHAR(128) NOT NULL,
    "issued_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vote_receipts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "result_versions" (
    "id" TEXT NOT NULL,
    "election_id" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "status" "ResultStatus" NOT NULL DEFAULT 'DRAFT',
    "rule_snapshot" JSONB NOT NULL,
    "totals_snapshot" JSONB,
    "reason" TEXT,
    "prepared_by_id" TEXT NOT NULL,
    "reviewed_by_id" TEXT,
    "certified_by_id" TEXT,
    "published_by_id" TEXT,
    "prepared_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewed_at" TIMESTAMPTZ(6),
    "certified_at" TIMESTAMPTZ(6),
    "published_at" TIMESTAMPTZ(6),
    "superseded_at" TIMESTAMPTZ(6),

    CONSTRAINT "result_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "result_tallies" (
    "id" TEXT NOT NULL,
    "result_version_id" TEXT NOT NULL,
    "election_id" TEXT NOT NULL,
    "position_id" TEXT NOT NULL,
    "nomination_id" TEXT,
    "valid_vote_count" INTEGER NOT NULL DEFAULT 0,
    "abstention_count" INTEGER NOT NULL DEFAULT 0,
    "turnout_count" INTEGER NOT NULL DEFAULT 0,
    "turnout_denominator" INTEGER NOT NULL DEFAULT 0,
    "percentage" DECIMAL(7,4),
    "is_winner" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "result_tallies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "complaints" (
    "id" TEXT NOT NULL,
    "reference" VARCHAR(40) NOT NULL,
    "election_id" TEXT NOT NULL,
    "submitter_id" TEXT NOT NULL,
    "assigned_to_id" TEXT,
    "decided_by_id" TEXT,
    "category" VARCHAR(80) NOT NULL,
    "position_id" TEXT,
    "description" TEXT NOT NULL,
    "status" "ComplaintStatus" NOT NULL DEFAULT 'SUBMITTED',
    "decision" "ComplaintDecision",
    "decision_reason" TEXT,
    "submitted_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "response_due_at" TIMESTAMPTZ(6),
    "decided_at" TIMESTAMPTZ(6),
    "closed_at" TIMESTAMPTZ(6),

    CONSTRAINT "complaints_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "complaint_evidence" (
    "id" TEXT NOT NULL,
    "complaint_id" TEXT NOT NULL,
    "storage_key" VARCHAR(500) NOT NULL,
    "original_name" VARCHAR(255) NOT NULL,
    "media_type" VARCHAR(120) NOT NULL,
    "size_bytes" BIGINT NOT NULL,
    "checksum" VARCHAR(128),
    "uploaded_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "complaint_evidence_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "complaint_events" (
    "id" TEXT NOT NULL,
    "complaint_id" TEXT NOT NULL,
    "actor_id" TEXT,
    "status" "ComplaintStatus" NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "complaint_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_events" (
    "id" TEXT NOT NULL,
    "actor_id" TEXT,
    "service_name" VARCHAR(120),
    "action" VARCHAR(120) NOT NULL,
    "target_type" VARCHAR(120) NOT NULL,
    "target_id" VARCHAR(128),
    "outcome" VARCHAR(48) NOT NULL,
    "correlation_id" VARCHAR(128),
    "metadata" JSONB,
    "occurred_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "channel" "NotificationChannel" NOT NULL,
    "status" "NotificationStatus" NOT NULL DEFAULT 'PENDING',
    "template_key" VARCHAR(120) NOT NULL,
    "provider_reference" VARCHAR(200),
    "payload" JSONB NOT NULL,
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "scheduled_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "sent_at" TIMESTAMPTZ(6),
    "last_error" VARCHAR(500),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "system_configurations" (
    "key" VARCHAR(120) NOT NULL,
    "value" JSONB NOT NULL,
    "description" VARCHAR(500),
    "updated_by_id" TEXT,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "system_configurations_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "roster_import_jobs" (
    "id" TEXT NOT NULL,
    "imported_by_id" TEXT NOT NULL,
    "category" "ElectionCategory" NOT NULL,
    "source_name" VARCHAR(200) NOT NULL,
    "status" "RosterImportStatus" NOT NULL DEFAULT 'PENDING',
    "total_rows" INTEGER NOT NULL DEFAULT 0,
    "accepted_rows" INTEGER NOT NULL DEFAULT 0,
    "rejected_rows" INTEGER NOT NULL DEFAULT 0,
    "reviewed_by_id" TEXT,
    "reviewed_at" TIMESTAMPTZ(6),
    "completed_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "roster_import_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roster_import_rows" (
    "id" TEXT NOT NULL,
    "job_id" TEXT NOT NULL,
    "row_number" INTEGER NOT NULL,
    "record" JSONB NOT NULL,
    "errors" JSONB,
    "accepted" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "roster_import_rows_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "user_accounts_email_key" ON "user_accounts"("email");

-- CreateIndex
CREATE UNIQUE INDEX "user_accounts_username_key" ON "user_accounts"("username");

-- CreateIndex
CREATE INDEX "user_accounts_status_created_at_idx" ON "user_accounts"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "student_profiles_user_id_key" ON "student_profiles"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "student_profiles_student_id_key" ON "student_profiles"("student_id");

-- CreateIndex
CREATE INDEX "student_profiles_faculty_id_department_id_idx" ON "student_profiles"("faculty_id", "department_id");

-- CreateIndex
CREATE UNIQUE INDEX "staff_profiles_user_id_key" ON "staff_profiles"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "staff_profiles_staff_id_key" ON "staff_profiles"("staff_id");

-- CreateIndex
CREATE INDEX "staff_profiles_faculty_id_department_id_idx" ON "staff_profiles"("faculty_id", "department_id");

-- CreateIndex
CREATE UNIQUE INDEX "faculties_code_key" ON "faculties"("code");

-- CreateIndex
CREATE UNIQUE INDEX "faculties_name_key" ON "faculties"("name");

-- CreateIndex
CREATE UNIQUE INDEX "departments_faculty_id_code_key" ON "departments"("faculty_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "departments_faculty_id_name_key" ON "departments"("faculty_id", "name");

-- CreateIndex
CREATE UNIQUE INDEX "departments_faculty_id_id_unique" ON "departments"("faculty_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "roles_key_key" ON "roles"("key");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_key_key" ON "permissions"("key");

-- CreateIndex
CREATE INDEX "user_roles_user_id_revoked_at_idx" ON "user_roles"("user_id", "revoked_at");

-- CreateIndex
CREATE INDEX "user_roles_election_id_role_id_idx" ON "user_roles"("election_id", "role_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_roles_user_id_role_id_election_id_faculty_id_departmen_key" ON "user_roles"("user_id", "role_id", "election_id", "faculty_id", "department_id");

-- CreateIndex
CREATE UNIQUE INDEX "user_sessions_token_digest_key" ON "user_sessions"("token_digest");

-- CreateIndex
CREATE INDEX "user_sessions_user_id_expires_at_idx" ON "user_sessions"("user_id", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "email_verification_tokens_token_digest_key" ON "email_verification_tokens"("token_digest");

-- CreateIndex
CREATE INDEX "email_verification_tokens_user_id_expires_at_idx" ON "email_verification_tokens"("user_id", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "password_reset_tokens_token_digest_key" ON "password_reset_tokens"("token_digest");

-- CreateIndex
CREATE INDEX "password_reset_tokens_user_id_expires_at_idx" ON "password_reset_tokens"("user_id", "expires_at");

-- CreateIndex
CREATE INDEX "login_attempts_identifier_hash_attempted_at_idx" ON "login_attempts"("identifier_hash", "attempted_at");

-- CreateIndex
CREATE INDEX "login_attempts_source_hash_attempted_at_idx" ON "login_attempts"("source_hash", "attempted_at");

-- CreateIndex
CREATE UNIQUE INDEX "elections_slug_key" ON "elections"("slug");

-- CreateIndex
CREATE INDEX "elections_category_status_idx" ON "elections"("category", "status");

-- CreateIndex
CREATE INDEX "elections_status_voting_opens_at_voting_closes_at_idx" ON "elections"("status", "voting_opens_at", "voting_closes_at");

-- CreateIndex
CREATE INDEX "election_positions_election_id_display_order_idx" ON "election_positions"("election_id", "display_order");

-- CreateIndex
CREATE UNIQUE INDEX "election_positions_election_id_code_key" ON "election_positions"("election_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "election_positions_id_election_id_key" ON "election_positions"("id", "election_id");

-- CreateIndex
CREATE UNIQUE INDEX "candidates_election_id_user_id_key" ON "candidates"("election_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "candidates_id_election_id_key" ON "candidates"("id", "election_id");

-- CreateIndex
CREATE UNIQUE INDEX "election_stages_election_id_code_key" ON "election_stages"("election_id", "code");

-- CreateIndex
CREATE UNIQUE INDEX "election_stages_election_id_sequence_key" ON "election_stages"("election_id", "sequence");

-- CreateIndex
CREATE UNIQUE INDEX "election_stages_id_election_id_key" ON "election_stages"("id", "election_id");

-- CreateIndex
CREATE INDEX "election_stage_transitions_election_id_transitioned_at_idx" ON "election_stage_transitions"("election_id", "transitioned_at");

-- CreateIndex
CREATE UNIQUE INDEX "voter_list_snapshots_election_id_version_key" ON "voter_list_snapshots"("election_id", "version");

-- CreateIndex
CREATE UNIQUE INDEX "voter_list_snapshots_id_election_id_key" ON "voter_list_snapshots"("id", "election_id");

-- CreateIndex
CREATE INDEX "voter_list_snapshot_entries_snapshot_id_is_eligible_idx" ON "voter_list_snapshot_entries"("snapshot_id", "is_eligible");

-- CreateIndex
CREATE UNIQUE INDEX "voter_list_snapshot_entries_snapshot_id_institutional_id_key" ON "voter_list_snapshot_entries"("snapshot_id", "institutional_id");

-- CreateIndex
CREATE UNIQUE INDEX "voter_list_snapshot_entries_id_election_id_key" ON "voter_list_snapshot_entries"("id", "election_id");

-- CreateIndex
CREATE UNIQUE INDEX "election_voter_eligibility_snapshot_entry_id_key" ON "election_voter_eligibility"("snapshot_entry_id");

-- CreateIndex
CREATE INDEX "election_voter_eligibility_election_id_is_eligible_idx" ON "election_voter_eligibility"("election_id", "is_eligible");

-- CreateIndex
CREATE UNIQUE INDEX "election_voter_eligibility_election_id_user_id_key" ON "election_voter_eligibility"("election_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "election_voter_eligibility_id_election_id_user_id_key" ON "election_voter_eligibility"("id", "election_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "election_voter_eligibility_snapshot_entry_id_election_id_key" ON "election_voter_eligibility"("snapshot_entry_id", "election_id");

-- CreateIndex
CREATE INDEX "election_committee_assignments_election_id_is_conflicted_idx" ON "election_committee_assignments"("election_id", "is_conflicted");

-- CreateIndex
CREATE UNIQUE INDEX "election_committee_assignments_election_id_user_id_duty_key" ON "election_committee_assignments"("election_id", "user_id", "duty");

-- CreateIndex
CREATE INDEX "candidate_nominations_election_id_status_idx" ON "candidate_nominations"("election_id", "status");

-- CreateIndex
CREATE INDEX "candidate_nominations_position_id_status_idx" ON "candidate_nominations"("position_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "candidate_nominations_candidate_id_election_id_position_id_key" ON "candidate_nominations"("candidate_id", "election_id", "position_id");

-- CreateIndex
CREATE UNIQUE INDEX "candidate_nominations_id_position_id_election_id_key" ON "candidate_nominations"("id", "position_id", "election_id");

-- CreateIndex
CREATE UNIQUE INDEX "candidate_endorsements_nomination_id_endorser_id_key" ON "candidate_endorsements"("nomination_id", "endorser_id");

-- CreateIndex
CREATE INDEX "nomination_documents_nomination_id_idx" ON "nomination_documents"("nomination_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_transactions_provider_reference_key" ON "payment_transactions"("provider_reference");

-- CreateIndex
CREATE UNIQUE INDEX "payment_transactions_idempotency_key_key" ON "payment_transactions"("idempotency_key");

-- CreateIndex
CREATE INDEX "payment_transactions_election_id_status_idx" ON "payment_transactions"("election_id", "status");

-- CreateIndex
CREATE INDEX "payment_transactions_user_id_election_id_idx" ON "payment_transactions"("user_id", "election_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_transactions_id_election_id_key" ON "payment_transactions"("id", "election_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_transactions_id_election_id_user_id_key" ON "payment_transactions"("id", "election_id", "user_id");

-- CreateIndex
CREATE INDEX "payment_events_election_id_received_at_idx" ON "payment_events"("election_id", "received_at");

-- CreateIndex
CREATE UNIQUE INDEX "payment_events_provider_provider_event_id_key" ON "payment_events"("provider", "provider_event_id");

-- CreateIndex
CREATE INDEX "voting_entitlements_election_id_status_idx" ON "voting_entitlements"("election_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "voting_entitlements_election_id_user_id_key" ON "voting_entitlements"("election_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "voting_entitlements_id_election_id_key" ON "voting_entitlements"("id", "election_id");

-- CreateIndex
CREATE UNIQUE INDEX "voting_entitlements_eligibility_id_election_id_user_id_key" ON "voting_entitlements"("eligibility_id", "election_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "voting_entitlements_payment_transaction_id_election_id_user_key" ON "voting_entitlements"("payment_transaction_id", "election_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "voting_credentials_digest_key" ON "voting_credentials"("digest");

-- CreateIndex
CREATE INDEX "voting_credentials_entitlement_id_expires_at_idx" ON "voting_credentials"("entitlement_id", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "voting_sessions_token_digest_key" ON "voting_sessions"("token_digest");

-- CreateIndex
CREATE INDEX "voting_sessions_entitlement_id_status_expires_at_idx" ON "voting_sessions"("entitlement_id", "status", "expires_at");

-- CreateIndex
CREATE INDEX "voter_participation_election_id_submitted_at_idx" ON "voter_participation"("election_id", "submitted_at");

-- CreateIndex
CREATE UNIQUE INDEX "voter_participation_election_id_user_id_key" ON "voter_participation"("election_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "voter_participation_eligibility_id_election_id_user_id_key" ON "voter_participation"("eligibility_id", "election_id", "user_id");

-- CreateIndex
CREATE UNIQUE INDEX "voter_participation_receipt_id_election_id_key" ON "voter_participation"("receipt_id", "election_id");

-- CreateIndex
CREATE INDEX "ballots_election_id_submitted_at_idx" ON "ballots"("election_id", "submitted_at");

-- CreateIndex
CREATE UNIQUE INDEX "ballots_id_election_id_key" ON "ballots"("id", "election_id");

-- CreateIndex
CREATE UNIQUE INDEX "ballots_election_id_idempotency_digest_key" ON "ballots"("election_id", "idempotency_digest");

-- CreateIndex
CREATE INDEX "ballot_selections_election_id_position_id_idx" ON "ballot_selections"("election_id", "position_id");

-- CreateIndex
CREATE UNIQUE INDEX "ballot_selections_ballot_id_position_id_key" ON "ballot_selections"("ballot_id", "position_id");

-- CreateIndex
CREATE UNIQUE INDEX "vote_receipts_reference_digest_key" ON "vote_receipts"("reference_digest");

-- CreateIndex
CREATE INDEX "vote_receipts_election_id_issued_at_idx" ON "vote_receipts"("election_id", "issued_at");

-- CreateIndex
CREATE UNIQUE INDEX "vote_receipts_id_election_id_key" ON "vote_receipts"("id", "election_id");

-- CreateIndex
CREATE INDEX "result_versions_election_id_status_idx" ON "result_versions"("election_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "result_versions_election_id_version_key" ON "result_versions"("election_id", "version");

-- CreateIndex
CREATE INDEX "result_tallies_election_id_position_id_idx" ON "result_tallies"("election_id", "position_id");

-- CreateIndex
CREATE UNIQUE INDEX "result_tallies_result_version_id_position_id_nomination_id_key" ON "result_tallies"("result_version_id", "position_id", "nomination_id");

-- CreateIndex
CREATE UNIQUE INDEX "complaints_reference_key" ON "complaints"("reference");

-- CreateIndex
CREATE INDEX "complaints_election_id_status_submitted_at_idx" ON "complaints"("election_id", "status", "submitted_at");

-- CreateIndex
CREATE INDEX "complaints_assigned_to_id_status_idx" ON "complaints"("assigned_to_id", "status");

-- CreateIndex
CREATE INDEX "complaint_evidence_complaint_id_uploaded_at_idx" ON "complaint_evidence"("complaint_id", "uploaded_at");

-- CreateIndex
CREATE INDEX "complaint_events_complaint_id_created_at_idx" ON "complaint_events"("complaint_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_events_occurred_at_idx" ON "audit_events"("occurred_at");

-- CreateIndex
CREATE INDEX "audit_events_actor_id_occurred_at_idx" ON "audit_events"("actor_id", "occurred_at");

-- CreateIndex
CREATE INDEX "audit_events_target_type_target_id_idx" ON "audit_events"("target_type", "target_id");

-- CreateIndex
CREATE INDEX "notifications_status_scheduled_at_idx" ON "notifications"("status", "scheduled_at");

-- CreateIndex
CREATE INDEX "notifications_user_id_created_at_idx" ON "notifications"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "roster_import_jobs_status_created_at_idx" ON "roster_import_jobs"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "roster_import_rows_job_id_row_number_key" ON "roster_import_rows"("job_id", "row_number");

-- AddForeignKey
ALTER TABLE "user_accounts" ADD CONSTRAINT "user_accounts_approved_by_id_fkey" FOREIGN KEY ("approved_by_id") REFERENCES "user_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_faculty_id_fkey" FOREIGN KEY ("faculty_id") REFERENCES "faculties"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_profiles" ADD CONSTRAINT "student_profiles_faculty_id_department_id_fkey" FOREIGN KEY ("faculty_id", "department_id") REFERENCES "departments"("faculty_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_profiles" ADD CONSTRAINT "staff_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_profiles" ADD CONSTRAINT "staff_profiles_faculty_id_fkey" FOREIGN KEY ("faculty_id") REFERENCES "faculties"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_profiles" ADD CONSTRAINT "staff_profiles_faculty_id_department_id_fkey" FOREIGN KEY ("faculty_id", "department_id") REFERENCES "departments"("faculty_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "departments" ADD CONSTRAINT "departments_faculty_id_fkey" FOREIGN KEY ("faculty_id") REFERENCES "faculties"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_election_id_fkey" FOREIGN KEY ("election_id") REFERENCES "elections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_faculty_id_fkey" FOREIGN KEY ("faculty_id") REFERENCES "faculties"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_faculty_id_department_id_fkey" FOREIGN KEY ("faculty_id", "department_id") REFERENCES "departments"("faculty_id", "id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_sessions" ADD CONSTRAINT "user_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "email_verification_tokens" ADD CONSTRAINT "email_verification_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "login_attempts" ADD CONSTRAINT "login_attempts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "elections" ADD CONSTRAINT "elections_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "elections" ADD CONSTRAINT "elections_manager_id_fkey" FOREIGN KEY ("manager_id") REFERENCES "user_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "election_positions" ADD CONSTRAINT "election_positions_election_id_fkey" FOREIGN KEY ("election_id") REFERENCES "elections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "election_positions" ADD CONSTRAINT "election_positions_faculty_id_fkey" FOREIGN KEY ("faculty_id") REFERENCES "faculties"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "election_positions" ADD CONSTRAINT "election_positions_faculty_id_department_id_fkey" FOREIGN KEY ("faculty_id", "department_id") REFERENCES "departments"("faculty_id", "id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "candidates" ADD CONSTRAINT "candidates_election_id_fkey" FOREIGN KEY ("election_id") REFERENCES "elections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "candidates" ADD CONSTRAINT "candidates_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "election_stages" ADD CONSTRAINT "election_stages_election_id_fkey" FOREIGN KEY ("election_id") REFERENCES "elections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "election_stage_transitions" ADD CONSTRAINT "election_stage_transitions_election_id_fkey" FOREIGN KEY ("election_id") REFERENCES "elections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "election_stage_transitions" ADD CONSTRAINT "election_stage_transitions_from_stage_id_election_id_fkey" FOREIGN KEY ("from_stage_id", "election_id") REFERENCES "election_stages"("id", "election_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "election_stage_transitions" ADD CONSTRAINT "election_stage_transitions_to_stage_id_election_id_fkey" FOREIGN KEY ("to_stage_id", "election_id") REFERENCES "election_stages"("id", "election_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voter_list_snapshots" ADD CONSTRAINT "voter_list_snapshots_election_id_fkey" FOREIGN KEY ("election_id") REFERENCES "elections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voter_list_snapshots" ADD CONSTRAINT "voter_list_snapshots_imported_by_id_fkey" FOREIGN KEY ("imported_by_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voter_list_snapshot_entries" ADD CONSTRAINT "voter_list_snapshot_entries_snapshot_id_election_id_fkey" FOREIGN KEY ("snapshot_id", "election_id") REFERENCES "voter_list_snapshots"("id", "election_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voter_list_snapshot_entries" ADD CONSTRAINT "voter_list_snapshot_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "election_voter_eligibility" ADD CONSTRAINT "election_voter_eligibility_election_id_fkey" FOREIGN KEY ("election_id") REFERENCES "elections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "election_voter_eligibility" ADD CONSTRAINT "election_voter_eligibility_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "election_voter_eligibility" ADD CONSTRAINT "election_voter_eligibility_snapshot_entry_id_election_id_fkey" FOREIGN KEY ("snapshot_entry_id", "election_id") REFERENCES "voter_list_snapshot_entries"("id", "election_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "election_committee_assignments" ADD CONSTRAINT "election_committee_assignments_election_id_fkey" FOREIGN KEY ("election_id") REFERENCES "elections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "election_committee_assignments" ADD CONSTRAINT "election_committee_assignments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "candidate_nominations" ADD CONSTRAINT "candidate_nominations_election_id_fkey" FOREIGN KEY ("election_id") REFERENCES "elections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "candidate_nominations" ADD CONSTRAINT "candidate_nominations_position_id_election_id_fkey" FOREIGN KEY ("position_id", "election_id") REFERENCES "election_positions"("id", "election_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "candidate_nominations" ADD CONSTRAINT "candidate_nominations_candidate_id_election_id_fkey" FOREIGN KEY ("candidate_id", "election_id") REFERENCES "candidates"("id", "election_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "candidate_nominations" ADD CONSTRAINT "candidate_nominations_reviewer_id_fkey" FOREIGN KEY ("reviewer_id") REFERENCES "user_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "candidate_endorsements" ADD CONSTRAINT "candidate_endorsements_nomination_id_fkey" FOREIGN KEY ("nomination_id") REFERENCES "candidate_nominations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "candidate_endorsements" ADD CONSTRAINT "candidate_endorsements_endorser_id_fkey" FOREIGN KEY ("endorser_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "nomination_documents" ADD CONSTRAINT "nomination_documents_nomination_id_fkey" FOREIGN KEY ("nomination_id") REFERENCES "candidate_nominations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_election_id_fkey" FOREIGN KEY ("election_id") REFERENCES "elections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_transactions" ADD CONSTRAINT "payment_transactions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_events" ADD CONSTRAINT "payment_events_election_id_fkey" FOREIGN KEY ("election_id") REFERENCES "elections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_events" ADD CONSTRAINT "payment_events_transaction_id_election_id_fkey" FOREIGN KEY ("transaction_id", "election_id") REFERENCES "payment_transactions"("id", "election_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_entitlements" ADD CONSTRAINT "voting_entitlements_election_id_fkey" FOREIGN KEY ("election_id") REFERENCES "elections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_entitlements" ADD CONSTRAINT "voting_entitlements_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_entitlements" ADD CONSTRAINT "voting_entitlements_eligibility_id_election_id_user_id_fkey" FOREIGN KEY ("eligibility_id", "election_id", "user_id") REFERENCES "election_voter_eligibility"("id", "election_id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_entitlements" ADD CONSTRAINT "voting_entitlements_payment_transaction_id_election_id_use_fkey" FOREIGN KEY ("payment_transaction_id", "election_id", "user_id") REFERENCES "payment_transactions"("id", "election_id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_credentials" ADD CONSTRAINT "voting_credentials_entitlement_id_election_id_fkey" FOREIGN KEY ("entitlement_id", "election_id") REFERENCES "voting_entitlements"("id", "election_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_sessions" ADD CONSTRAINT "voting_sessions_election_id_fkey" FOREIGN KEY ("election_id") REFERENCES "elections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voting_sessions" ADD CONSTRAINT "voting_sessions_entitlement_id_election_id_fkey" FOREIGN KEY ("entitlement_id", "election_id") REFERENCES "voting_entitlements"("id", "election_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voter_participation" ADD CONSTRAINT "voter_participation_election_id_fkey" FOREIGN KEY ("election_id") REFERENCES "elections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voter_participation" ADD CONSTRAINT "voter_participation_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voter_participation" ADD CONSTRAINT "voter_participation_eligibility_id_election_id_user_id_fkey" FOREIGN KEY ("eligibility_id", "election_id", "user_id") REFERENCES "election_voter_eligibility"("id", "election_id", "user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "voter_participation" ADD CONSTRAINT "voter_participation_receipt_id_election_id_fkey" FOREIGN KEY ("receipt_id", "election_id") REFERENCES "vote_receipts"("id", "election_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ballots" ADD CONSTRAINT "ballots_election_id_fkey" FOREIGN KEY ("election_id") REFERENCES "elections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ballot_selections" ADD CONSTRAINT "ballot_selections_ballot_id_election_id_fkey" FOREIGN KEY ("ballot_id", "election_id") REFERENCES "ballots"("id", "election_id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ballot_selections" ADD CONSTRAINT "ballot_selections_position_id_election_id_fkey" FOREIGN KEY ("position_id", "election_id") REFERENCES "election_positions"("id", "election_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ballot_selections" ADD CONSTRAINT "ballot_selections_nomination_id_position_id_election_id_fkey" FOREIGN KEY ("nomination_id", "position_id", "election_id") REFERENCES "candidate_nominations"("id", "position_id", "election_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "vote_receipts" ADD CONSTRAINT "vote_receipts_election_id_fkey" FOREIGN KEY ("election_id") REFERENCES "elections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_versions" ADD CONSTRAINT "result_versions_election_id_fkey" FOREIGN KEY ("election_id") REFERENCES "elections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_versions" ADD CONSTRAINT "result_versions_prepared_by_id_fkey" FOREIGN KEY ("prepared_by_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_versions" ADD CONSTRAINT "result_versions_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_versions" ADD CONSTRAINT "result_versions_certified_by_id_fkey" FOREIGN KEY ("certified_by_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_versions" ADD CONSTRAINT "result_versions_published_by_id_fkey" FOREIGN KEY ("published_by_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_tallies" ADD CONSTRAINT "result_tallies_result_version_id_fkey" FOREIGN KEY ("result_version_id") REFERENCES "result_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_tallies" ADD CONSTRAINT "result_tallies_position_id_election_id_fkey" FOREIGN KEY ("position_id", "election_id") REFERENCES "election_positions"("id", "election_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "result_tallies" ADD CONSTRAINT "result_tallies_nomination_id_position_id_election_id_fkey" FOREIGN KEY ("nomination_id", "position_id", "election_id") REFERENCES "candidate_nominations"("id", "position_id", "election_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_election_id_fkey" FOREIGN KEY ("election_id") REFERENCES "elections"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_submitter_id_fkey" FOREIGN KEY ("submitter_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_assigned_to_id_fkey" FOREIGN KEY ("assigned_to_id") REFERENCES "user_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaints" ADD CONSTRAINT "complaints_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "user_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaint_evidence" ADD CONSTRAINT "complaint_evidence_complaint_id_fkey" FOREIGN KEY ("complaint_id") REFERENCES "complaints"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaint_events" ADD CONSTRAINT "complaint_events_complaint_id_fkey" FOREIGN KEY ("complaint_id") REFERENCES "complaints"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "complaint_events" ADD CONSTRAINT "complaint_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "user_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_events" ADD CONSTRAINT "audit_events_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "user_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "user_accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "system_configurations" ADD CONSTRAINT "system_configurations_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "user_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "roster_import_jobs" ADD CONSTRAINT "roster_import_jobs_imported_by_id_fkey" FOREIGN KEY ("imported_by_id") REFERENCES "user_accounts"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "roster_import_jobs" ADD CONSTRAINT "roster_import_jobs_reviewed_by_id_fkey" FOREIGN KEY ("reviewed_by_id") REFERENCES "user_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "roster_import_rows" ADD CONSTRAINT "roster_import_rows_job_id_fkey" FOREIGN KEY ("job_id") REFERENCES "roster_import_jobs"("id") ON DELETE CASCADE ON UPDATE CASCADE;
