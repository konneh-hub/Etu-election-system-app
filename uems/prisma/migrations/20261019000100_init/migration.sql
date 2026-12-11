-- UEMS PostgreSQL schema baseline.
-- PostgreSQL 16. Run with a migration owner able to create schemas and extensions.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS citext;

CREATE SCHEMA IF NOT EXISTS iam;
CREATE SCHEMA IF NOT EXISTS election;
CREATE SCHEMA IF NOT EXISTS voting;
CREATE SCHEMA IF NOT EXISTS audit;

CREATE TYPE iam."AccountStatus" AS ENUM ('PENDING_ACTIVATION','ACTIVE','SUSPENDED','INACTIVE');
CREATE TYPE iam."RegistrationRequestStatus" AS ENUM ('PENDING_REVIEW','CHANGES_REQUESTED','APPROVED','REJECTED','WITHDRAWN');
CREATE TYPE iam."RoleScopeType" AS ENUM ('GLOBAL','ELECTION','FACULTY','CONTEST');
CREATE TYPE iam."InstitutionMemberType" AS ENUM ('STUDENT','STAFF','OTHER_APPROVED');
CREATE TYPE iam."VerificationStatus" AS ENUM ('PENDING','VERIFIED','REJECTED','EXPIRED');

CREATE TYPE election."ElectionType" AS ENUM ('SRC','FACULTY','DEPARTMENT');
CREATE TYPE election."ElectionState" AS ENUM ('DRAFT','PENDING_APPROVAL','SCHEDULED','OPEN','CLOSED','RESULTS_PENDING','APPROVED','PUBLISHED','ARCHIVED','CANCELLED');
CREATE TYPE election."CountingMethod" AS ENUM ('FIRST_PAST_THE_POST');
CREATE TYPE election."EligibilityStatus" AS ENUM ('ACTIVE','REMOVED','EXCEPTION');
CREATE TYPE election."EligibilitySource" AS ENUM ('IMPORT','MANUAL_EXCEPTION');
CREATE TYPE election."ImportBatchStatus" AS ENUM ('STAGED','VALIDATED','CONFIRMED','REJECTED');
CREATE TYPE election."NominationStatus" AS ENUM ('DRAFT','SUBMITTED','UNDER_REVIEW','NEEDS_CORRECTION','APPROVED','REJECTED','WITHDRAWN');
CREATE TYPE election."ApprovalSubjectType" AS ENUM ('ELECTION_CONFIG','VOTER_ROLL','NOMINATION','OPEN_ELECTION','CLOSE_ELECTION','RESULTS','ROLE_CHANGE');
CREATE TYPE election."ApprovalDecision" AS ENUM ('PENDING','APPROVED','RETURNED');
CREATE TYPE election."LockExceptionStatus" AS ENUM ('REQUESTED','APPROVED','DENIED','USED');
CREATE TYPE election."LockExceptionTarget" AS ENUM ('VOTER_ROLL','CONFIGURATION');
CREATE TYPE election."ElectionKeyStatus" AS ENUM ('ACTIVE','RETIRED');
CREATE TYPE election."ComplaintCategory" AS ENUM ('COMPLAINT','INCIDENT','DISPUTE');
CREATE TYPE election."ComplaintStatus" AS ENUM ('OPEN','INVESTIGATING','RESOLVED','CLOSED');
CREATE TYPE election."DeliveryStatus" AS ENUM ('QUEUED','SENT','FAILED');
CREATE TYPE election."TokenPurpose" AS ENUM ('VOTE','PLAN_SUBMISSION');
CREATE TYPE election."TokenStatus" AS ENUM ('ISSUED','CONSUMED','REVOKED','EXPIRED');
CREATE TYPE election."QualificationStatus" AS ENUM ('PENDING','QUALIFIED','REJECTED','REVOKED');
CREATE TYPE election."CandidatePlanStatus" AS ENUM ('SUBMITTED','UNDER_REVIEW','APPROVED','REJECTED','WITHDRAWN');
CREATE TYPE election."ElectionConfigStatus" AS ENUM ('DRAFT','ACTIVE','SUPERSEDED');
CREATE TYPE audit."ResultStatus" AS ENUM ('DRAFT','VALIDATED','APPROVED','PUBLISHED','SUPERSEDED');

CREATE TABLE iam.user_account (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 idp_subject text UNIQUE,
 email citext NOT NULL UNIQUE,
 full_name varchar(200) NOT NULL,
 status iam."AccountStatus" NOT NULL DEFAULT 'PENDING_ACTIVATION',
 mfa_enrolled boolean NOT NULL DEFAULT false,
 last_login_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 deleted_at timestamptz
);
CREATE TABLE iam.registration_request (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 email citext NOT NULL,
 full_name varchar(200) NOT NULL,
 organisation varchar(200),
 identity_verified_at timestamptz,
 verified_contact boolean NOT NULL DEFAULT false,
 requested_role_code varchar(40) NOT NULL,
 requested_scope_type iam."RoleScopeType" NOT NULL,
 requested_scope_id uuid,
 purpose text NOT NULL,
 status iam."RegistrationRequestStatus" NOT NULL DEFAULT 'PENDING_REVIEW',
 linked_user_id uuid REFERENCES iam.user_account(id) ON DELETE RESTRICT,
 reviewed_by uuid REFERENCES iam.user_account(id) ON DELETE RESTRICT,
 decision_reason text,
 created_at timestamptz NOT NULL DEFAULT now(),
 reviewed_at timestamptz,
 CHECK ((requested_scope_type = 'GLOBAL' AND requested_scope_id IS NULL) OR (requested_scope_type <> 'GLOBAL' AND requested_scope_id IS NOT NULL)),
 CHECK (reviewed_by IS NULL OR linked_user_id IS NULL OR reviewed_by <> linked_user_id)
);
CREATE UNIQUE INDEX registration_request_one_open_per_email ON iam.registration_request(email) WHERE status IN ('PENDING_REVIEW','CHANGES_REQUESTED');
CREATE TABLE iam.session (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES iam.user_account(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL,
 token_hash bytea NOT NULL UNIQUE,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX session_user_expiry_idx ON iam.session(user_id, expires_at);
CREATE TABLE iam.role (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 code varchar(40) NOT NULL UNIQUE,
 name varchar(100) NOT NULL,
 description text
);
ALTER TABLE iam.registration_request ADD CONSTRAINT registration_request_role_code_fk FOREIGN KEY (requested_role_code) REFERENCES iam.role(code) ON DELETE RESTRICT;
CREATE TABLE iam.permission (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 code varchar(80) NOT NULL UNIQUE,
 description text
);
CREATE TABLE iam.role_permission (
 role_id uuid NOT NULL REFERENCES iam.role(id) ON DELETE RESTRICT,
 permission_id uuid NOT NULL REFERENCES iam.permission(id) ON DELETE RESTRICT,
 PRIMARY KEY(role_id, permission_id)
);
CREATE TABLE iam.user_role (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES iam.user_account(id) ON DELETE RESTRICT,
 role_id uuid NOT NULL REFERENCES iam.role(id) ON DELETE RESTRICT,
 scope_type iam."RoleScopeType" NOT NULL,
 scope_id uuid,
 granted_by uuid NOT NULL REFERENCES iam.user_account(id) ON DELETE RESTRICT,
 approved_by uuid REFERENCES iam.user_account(id) ON DELETE RESTRICT,
 source_request_id uuid REFERENCES iam.registration_request(id) ON DELETE RESTRICT,
 revoked_by uuid REFERENCES iam.user_account(id) ON DELETE RESTRICT,
 valid_from timestamptz NOT NULL,
 valid_until timestamptz,
 revoked_at timestamptz,
 granted_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((scope_type = 'GLOBAL' AND scope_id IS NULL) OR (scope_type <> 'GLOBAL' AND scope_id IS NOT NULL)),
 CHECK (valid_until IS NULL OR valid_until > valid_from),
 CHECK (approved_by IS NULL OR approved_by <> granted_by),
 CHECK (revoked_at IS NULL OR revoked_by IS NOT NULL)
);
CREATE INDEX user_role_effective_idx ON iam.user_role(user_id, valid_from, valid_until);
CREATE INDEX user_role_scope_idx ON iam.user_role(role_id, scope_type, scope_id);
CREATE UNIQUE INDEX user_role_active_global_unique ON iam.user_role(user_id, role_id) WHERE revoked_at IS NULL AND scope_type = 'GLOBAL';
CREATE UNIQUE INDEX user_role_active_scoped_unique ON iam.user_role(user_id, role_id, scope_type, scope_id) WHERE revoked_at IS NULL AND scope_type <> 'GLOBAL';
CREATE TABLE iam.institution_affiliation (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES iam.user_account(id) ON DELETE RESTRICT,
 institution_member_ref varchar(100) NOT NULL,
 member_type iam."InstitutionMemberType" NOT NULL,
 verification_source varchar(100) NOT NULL,
 verification_status iam."VerificationStatus" NOT NULL DEFAULT 'PENDING',
 verified_by uuid REFERENCES iam.user_account(id) ON DELETE RESTRICT,
 verified_at timestamptz,
 valid_from timestamptz NOT NULL,
 valid_until timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK (valid_until IS NULL OR valid_until > valid_from),
 CHECK ((verification_status <> 'VERIFIED') OR (verified_at IS NOT NULL))
);
CREATE UNIQUE INDEX institution_affiliation_member_ref_unique ON iam.institution_affiliation(verification_source, institution_member_ref);
CREATE INDEX institution_affiliation_current_idx ON iam.institution_affiliation(user_id, verification_status, valid_from, valid_until);
CREATE UNIQUE INDEX institution_affiliation_one_verified_indefinite_idx ON iam.institution_affiliation(user_id) WHERE verification_status = 'VERIFIED' AND valid_until IS NULL;

CREATE TABLE election.election (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 title varchar(200) NOT NULL,
 description text,
 type election."ElectionType" NOT NULL,
 timezone text NOT NULL,
 state election."ElectionState" NOT NULL DEFAULT 'DRAFT',
 nomination_open timestamptz,
 nomination_close timestamptz,
 voting_open timestamptz NOT NULL,
 voting_close timestamptz NOT NULL,
 config_version integer NOT NULL DEFAULT 1 CHECK (config_version > 0),
 created_by uuid NOT NULL REFERENCES iam.user_account(id) ON DELETE RESTRICT,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK (voting_close > voting_open),
 CHECK (nomination_open IS NULL OR nomination_close IS NULL OR nomination_close > nomination_open)
);
CREATE INDEX election_state_window_idx ON election.election(state, voting_open, voting_close);
CREATE TABLE election.contest (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 election_id uuid NOT NULL REFERENCES election.election(id) ON DELETE RESTRICT,
 position varchar(150) NOT NULL,
 max_selections smallint NOT NULL DEFAULT 1 CHECK (max_selections >= 1),
 counting_method election."CountingMethod" NOT NULL DEFAULT 'FIRST_PAST_THE_POST',
 ballot_instructions text,
 display_order smallint NOT NULL DEFAULT 0,
 UNIQUE(election_id, position)
);
CREATE INDEX contest_election_order_idx ON election.contest(election_id, display_order);
CREATE UNIQUE INDEX contest_id_election_unique ON election.contest(id, election_id);
CREATE TABLE election.import_batch (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 election_id uuid NOT NULL REFERENCES election.election(id) ON DELETE RESTRICT,
 uploaded_by uuid NOT NULL REFERENCES iam.user_account(id) ON DELETE RESTRICT,
 status election."ImportBatchStatus" NOT NULL DEFAULT 'STAGED',
 error_rows integer NOT NULL DEFAULT 0 CHECK (error_rows >= 0),
 file_name text NOT NULL,
 total_rows integer NOT NULL DEFAULT 0 CHECK (total_rows >= 0),
 error_report jsonb,
 created_at timestamptz NOT NULL DEFAULT now(),
 confirmed_at timestamptz
);
CREATE INDEX import_batch_election_status_idx ON election.import_batch(election_id, status);
CREATE TABLE election.voter_eligibility (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 election_id uuid NOT NULL,
 contest_id uuid NOT NULL,
 voter_ref uuid NOT NULL REFERENCES iam.user_account(id) ON DELETE RESTRICT,
 status election."EligibilityStatus" NOT NULL DEFAULT 'ACTIVE',
 import_batch_id uuid REFERENCES election.import_batch(id) ON DELETE RESTRICT,
 source election."EligibilitySource" NOT NULL DEFAULT 'IMPORT',
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(contest_id, voter_ref),
 FOREIGN KEY (contest_id, election_id) REFERENCES election.contest(id, election_id) ON DELETE RESTRICT
);
CREATE INDEX voter_eligibility_election_status_idx ON election.voter_eligibility(election_id, status);
CREATE TABLE election.nomination (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 contest_id uuid NOT NULL REFERENCES election.contest(id) ON DELETE RESTRICT,
 applicant_ref uuid NOT NULL REFERENCES iam.user_account(id) ON DELETE RESTRICT,
 status election."NominationStatus" NOT NULL DEFAULT 'DRAFT',
 manifesto text,
 photo_ref text,
 submitted_at timestamptz,
 qualification_id uuid,
 plan_title varchar(200),
 plan_status election."CandidatePlanStatus",
 submission_token_id uuid UNIQUE,
 plan_submitted_at timestamptz,
 plan_reviewed_by uuid REFERENCES iam.user_account(id) ON DELETE RESTRICT,
 plan_reviewed_at timestamptz,
 plan_review_comment text,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(contest_id, applicant_ref),
 CHECK ((plan_status IS NULL AND plan_submitted_at IS NULL) OR
        (plan_status IS NOT NULL AND plan_submitted_at IS NOT NULL AND qualification_id IS NOT NULL
         AND submission_token_id IS NOT NULL AND plan_title IS NOT NULL AND manifesto IS NOT NULL))
);
CREATE INDEX nomination_contest_status_idx ON election.nomination(contest_id, status);
CREATE TABLE election.nomination_document (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 nomination_id uuid NOT NULL REFERENCES election.nomination(id) ON DELETE RESTRICT,
 storage_key text NOT NULL UNIQUE,
 mime_type text NOT NULL,
 size_bytes integer NOT NULL CHECK (size_bytes > 0),
 file_name text NOT NULL,
 uploaded_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX nomination_document_parent_idx ON election.nomination_document(nomination_id);
CREATE TABLE election.nomination_history (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 nomination_id uuid NOT NULL REFERENCES election.nomination(id) ON DELETE RESTRICT,
 from_status election."NominationStatus" NOT NULL,
 to_status election."NominationStatus" NOT NULL,
 reviewer_id uuid NOT NULL REFERENCES iam.user_account(id) ON DELETE RESTRICT,
 reason text NOT NULL,
 at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX nomination_history_parent_idx ON election.nomination_history(nomination_id, at);
CREATE TABLE election.approval (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 election_id uuid REFERENCES election.election(id) ON DELETE RESTRICT,
 subject_type election."ApprovalSubjectType" NOT NULL,
 subject_id uuid NOT NULL,
 requested_by uuid NOT NULL REFERENCES iam.user_account(id) ON DELETE RESTRICT,
 approved_by uuid REFERENCES iam.user_account(id) ON DELETE RESTRICT,
 decision election."ApprovalDecision" NOT NULL DEFAULT 'PENDING',
 reason text,
 created_at timestamptz NOT NULL DEFAULT now(),
 decided_at timestamptz,
 CHECK (approved_by IS NULL OR approved_by <> requested_by),
 CHECK ((decision = 'PENDING' AND decided_at IS NULL) OR (decision <> 'PENDING' AND decided_at IS NOT NULL)),
 CHECK (decision = 'PENDING' OR reason IS NOT NULL)
);
CREATE INDEX approval_election_decision_idx ON election.approval(election_id, decision);
CREATE INDEX approval_subject_idx ON election.approval(subject_type, subject_id);
CREATE TABLE election.lock_exception (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 election_id uuid NOT NULL REFERENCES election.election(id) ON DELETE RESTRICT,
 requested_by uuid NOT NULL REFERENCES iam.user_account(id) ON DELETE RESTRICT,
 approved_by uuid REFERENCES iam.user_account(id) ON DELETE RESTRICT,
 reason text NOT NULL,
 status election."LockExceptionStatus" NOT NULL DEFAULT 'REQUESTED',
 target election."LockExceptionTarget" NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 decided_at timestamptz,
 CHECK (approved_by IS NULL OR approved_by <> requested_by),
 CHECK ((status = 'REQUESTED' AND decided_at IS NULL) OR (status <> 'REQUESTED' AND decided_at IS NOT NULL))
);
CREATE TABLE election.election_key (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 election_id uuid NOT NULL REFERENCES election.election(id) ON DELETE RESTRICT,
 key_version smallint NOT NULL CHECK (key_version > 0),
 public_key bytea NOT NULL,
 threshold_k smallint NOT NULL,
 shares_n smallint NOT NULL,
 ceremony_at timestamptz NOT NULL,
 status election."ElectionKeyStatus" NOT NULL DEFAULT 'ACTIVE',
 UNIQUE(election_id, key_version),
 CHECK (threshold_k >= 2 AND threshold_k <= shares_n),
 CHECK (shares_n >= 2)
);
CREATE TABLE election.key_custodian (
 election_key_id uuid NOT NULL REFERENCES election.election_key(id) ON DELETE RESTRICT,
 user_id uuid NOT NULL REFERENCES iam.user_account(id) ON DELETE RESTRICT,
 share_fingerprint bytea NOT NULL,
 PRIMARY KEY(election_key_id, user_id)
);
CREATE TABLE election.complaint_incident (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 election_id uuid NOT NULL REFERENCES election.election(id) ON DELETE RESTRICT,
 category election."ComplaintCategory" NOT NULL,
 owner_id uuid REFERENCES iam.user_account(id) ON DELETE RESTRICT,
 status election."ComplaintStatus" NOT NULL DEFAULT 'OPEN',
 resolution text,
 description text NOT NULL,
 evidence_ref text,
 created_at timestamptz NOT NULL DEFAULT now(),
 resolved_at timestamptz,
 CHECK ((status IN ('RESOLVED','CLOSED') AND resolved_at IS NOT NULL) OR status IN ('OPEN','INVESTIGATING'))
);
CREATE TABLE election.notification (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 recipient_ref uuid NOT NULL REFERENCES iam.user_account(id) ON DELETE RESTRICT,
 template varchar(80) NOT NULL,
 delivery_status election."DeliveryStatus" NOT NULL DEFAULT 'QUEUED',
 at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notification_recipient_status_idx ON election.notification(recipient_ref, delivery_status, at);
CREATE TABLE election.access_token (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 election_id uuid NOT NULL REFERENCES election.election(id) ON DELETE RESTRICT,
 contest_id uuid REFERENCES election.contest(id) ON DELETE RESTRICT,
 user_id uuid NOT NULL REFERENCES iam.user_account(id) ON DELETE RESTRICT,
 purpose election."TokenPurpose" NOT NULL,
 token_hash bytea NOT NULL UNIQUE,
 status election."TokenStatus" NOT NULL DEFAULT 'ISSUED',
 issued_by uuid REFERENCES iam.user_account(id) ON DELETE RESTRICT,
 issued_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL,
 consumed_at timestamptz,
 consumption_ref uuid,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (expires_at > issued_at),
 CHECK ((status = 'CONSUMED' AND consumed_at IS NOT NULL) OR status <> 'CONSUMED'),
 CHECK ((purpose = 'VOTE' AND contest_id IS NOT NULL) OR purpose = 'PLAN_SUBMISSION')
);
CREATE INDEX access_token_user_scope_idx ON election.access_token(user_id, election_id, purpose, status);
CREATE INDEX access_token_election_scope_idx ON election.access_token(election_id, contest_id, purpose, status);
CREATE TABLE election.candidature_qualification (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 election_id uuid NOT NULL REFERENCES election.election(id) ON DELETE RESTRICT,
 contest_id uuid NOT NULL REFERENCES election.contest(id) ON DELETE RESTRICT,
 candidate_user_id uuid NOT NULL REFERENCES iam.user_account(id) ON DELETE RESTRICT,
 qualification_status election."QualificationStatus" NOT NULL DEFAULT 'PENDING',
 qualification_ref varchar(150),
 reviewed_by uuid REFERENCES iam.user_account(id) ON DELETE RESTRICT,
 reviewed_at timestamptz,
 valid_until timestamptz,
 notes_private text,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX qualification_candidate_scope_idx ON election.candidature_qualification(candidate_user_id, election_id, contest_id, qualification_status);
CREATE UNIQUE INDEX qualification_one_current_per_scope ON election.candidature_qualification(candidate_user_id, election_id, contest_id) WHERE qualification_status IN ('PENDING','QUALIFIED');
ALTER TABLE election.nomination
 ADD CONSTRAINT nomination_qualification_fk FOREIGN KEY (qualification_id) REFERENCES election.candidature_qualification(id) ON DELETE RESTRICT,
 ADD CONSTRAINT nomination_submission_token_fk FOREIGN KEY (submission_token_id) REFERENCES election.access_token(id) ON DELETE RESTRICT;
CREATE INDEX nomination_plan_scope_status_idx ON election.nomination(applicant_ref, contest_id, plan_status);
CREATE TABLE election.election_config (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 election_id uuid NOT NULL UNIQUE REFERENCES election.election(id) ON DELETE RESTRICT,
 settings jsonb NOT NULL,
 version integer NOT NULL DEFAULT 1 CHECK (version > 0),
 status election."ElectionConfigStatus" NOT NULL DEFAULT 'DRAFT',
 updated_by uuid NOT NULL REFERENCES iam.user_account(id) ON DELETE RESTRICT,
 approved_by uuid REFERENCES iam.user_account(id) ON DELETE RESTRICT,
 activated_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK ((status = 'ACTIVE' AND activated_at IS NOT NULL) OR status <> 'ACTIVE'),
 CHECK (approved_by IS NULL OR approved_by <> updated_by)
);
CREATE TABLE election.config_history (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 election_id uuid NOT NULL REFERENCES election.election(id) ON DELETE RESTRICT,
 config_version integer NOT NULL CHECK (config_version > 0),
 settings_snapshot jsonb NOT NULL,
 changed_by uuid NOT NULL REFERENCES iam.user_account(id) ON DELETE RESTRICT,
 approved_by uuid REFERENCES iam.user_account(id) ON DELETE RESTRICT,
 change_reason text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(election_id, config_version),
 CHECK (approved_by IS NULL OR approved_by <> changed_by)
);

-- Participation contains voter identity/participation only; ballot contains encrypted selections only.
-- Deliberately no foreign key from participation.voter_ref to iam.user_account and no relation to ballot.
CREATE TABLE voting.participation (
 contest_id uuid NOT NULL REFERENCES election.contest(id) ON DELETE RESTRICT,
 voter_ref uuid NOT NULL,
 receipt_ref text NOT NULL UNIQUE,
 idem_hash bytea NOT NULL,
 PRIMARY KEY(contest_id, voter_ref)
);
CREATE TABLE voting.ballot (
 ballot_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 contest_id uuid NOT NULL REFERENCES election.contest(id) ON DELETE RESTRICT,
 selections_enc bytea NOT NULL,
 key_version smallint NOT NULL CHECK (key_version > 0)
);
CREATE INDEX ballot_contest_idx ON voting.ballot(contest_id);
CREATE TABLE audit.result_version (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 contest_id uuid NOT NULL REFERENCES election.contest(id) ON DELETE RESTRICT,
 version integer NOT NULL CHECK (version > 0),
 totals jsonb NOT NULL,
 counting_method election."CountingMethod" NOT NULL,
 status audit."ResultStatus" NOT NULL DEFAULT 'DRAFT',
 approved_by uuid REFERENCES iam.user_account(id) ON DELETE RESTRICT,
 published_at timestamptz,
 ballots_counted integer NOT NULL CHECK (ballots_counted >= 0),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(contest_id, version),
 CHECK ((status = 'PUBLISHED' AND published_at IS NOT NULL) OR status <> 'PUBLISHED'),
 CHECK (status NOT IN ('APPROVED','PUBLISHED') OR approved_by IS NOT NULL)
);
CREATE INDEX result_version_contest_status_idx ON audit.result_version(contest_id, status);
CREATE TABLE audit.audit_event (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 at timestamptz NOT NULL DEFAULT now(),
 actor text NOT NULL,
 action text NOT NULL,
 target text,
 outcome text NOT NULL,
 correlation_ref text,
 prev_hash bytea,
 hash bytea NOT NULL
);
CREATE INDEX audit_event_at_idx ON audit.audit_event(at);
CREATE INDEX audit_event_actor_at_idx ON audit.audit_event(actor, at);

-- Approved election-state transitions. Application checks remain mandatory as well.
CREATE OR REPLACE FUNCTION election.enforce_state_transition() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.state = OLD.state THEN RETURN NEW; END IF;
 IF NOT (
   (OLD.state = 'DRAFT' AND NEW.state IN ('PENDING_APPROVAL','CANCELLED')) OR
   (OLD.state = 'PENDING_APPROVAL' AND NEW.state IN ('DRAFT','SCHEDULED','CANCELLED')) OR
   (OLD.state = 'SCHEDULED' AND NEW.state IN ('OPEN','CANCELLED')) OR
   (OLD.state = 'OPEN' AND NEW.state = 'CLOSED') OR
   (OLD.state = 'CLOSED' AND NEW.state = 'RESULTS_PENDING') OR
   (OLD.state = 'RESULTS_PENDING' AND NEW.state IN ('APPROVED','CLOSED')) OR
   (OLD.state = 'APPROVED' AND NEW.state IN ('PUBLISHED','RESULTS_PENDING')) OR
   (OLD.state = 'PUBLISHED' AND NEW.state = 'ARCHIVED')
 ) THEN
   RAISE EXCEPTION 'Invalid UEMS election state transition: % -> %', OLD.state, NEW.state USING ERRCODE = 'check_violation';
 END IF;
 IF NEW.state = 'OPEN' THEN
   IF now() < NEW.voting_open OR now() >= NEW.voting_close THEN
     RAISE EXCEPTION 'An election can open only during its approved voting window' USING ERRCODE = 'check_violation';
   END IF;
   IF NOT EXISTS (
     SELECT 1 FROM election.approval a
     WHERE a.election_id = NEW.id AND a.subject_type = 'OPEN_ELECTION'
       AND a.subject_id = NEW.id AND a.decision = 'APPROVED'
   ) THEN RAISE EXCEPTION 'An approved opening decision is required' USING ERRCODE = 'check_violation'; END IF;
 END IF;
 IF NEW.state = 'PUBLISHED' THEN
   IF NOT EXISTS (SELECT 1 FROM election.contest c WHERE c.election_id = NEW.id) OR
      EXISTS (
        SELECT 1 FROM election.contest c
        WHERE c.election_id = NEW.id AND NOT EXISTS (
          SELECT 1 FROM audit.result_version r WHERE r.contest_id = c.id AND r.status = 'PUBLISHED'
        )
      ) THEN RAISE EXCEPTION 'Every contest must have published results before the election is published' USING ERRCODE = 'check_violation'; END IF;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER election_state_transition BEFORE UPDATE OF state ON election.election FOR EACH ROW EXECUTE FUNCTION election.enforce_state_transition();

-- Once OPEN, election configuration/eligibility changes require a matching approved lock exception.
CREATE OR REPLACE FUNCTION election.require_open_lock_exception() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE eid uuid; has_exception boolean;
BEGIN
 IF TG_TABLE_NAME = 'election' THEN
   eid := COALESCE(NEW.id, OLD.id);
 ELSE
   eid := COALESCE(NEW.election_id, OLD.election_id);
 END IF;
 IF EXISTS (SELECT 1 FROM election.election e WHERE e.id = eid AND e.state = 'OPEN') THEN
   SELECT EXISTS (
     SELECT 1 FROM election.lock_exception le
     WHERE le.election_id = eid AND le.status = 'APPROVED'
       AND ((TG_TABLE_NAME = 'voter_eligibility' AND le.target = 'VOTER_ROLL')
         OR (TG_TABLE_NAME IN ('contest','election_config','election') AND le.target = 'CONFIGURATION'))
   ) INTO has_exception;
   IF NOT has_exception THEN RAISE EXCEPTION 'Election is open; an approved lock exception is required' USING ERRCODE = 'check_violation'; END IF;
 END IF;
 IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER voter_eligibility_open_lock BEFORE INSERT OR UPDATE OR DELETE ON election.voter_eligibility FOR EACH ROW EXECUTE FUNCTION election.require_open_lock_exception();
CREATE TRIGGER contest_open_lock BEFORE INSERT OR UPDATE OR DELETE ON election.contest FOR EACH ROW EXECUTE FUNCTION election.require_open_lock_exception();
CREATE TRIGGER election_config_open_lock BEFORE INSERT OR UPDATE OR DELETE ON election.election_config FOR EACH ROW EXECUTE FUNCTION election.require_open_lock_exception();
CREATE TRIGGER election_schedule_locked_after_open BEFORE UPDATE OF title, description, type, timezone, nomination_open, nomination_close, voting_open, voting_close, config_version ON election.election FOR EACH ROW EXECUTE FUNCTION election.require_open_lock_exception();

-- Immutable evidence. Application roles should receive INSERT/SELECT only on these tables.
CREATE OR REPLACE FUNCTION election.reject_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'Append-only UEMS evidence cannot be changed or deleted' USING ERRCODE = 'insufficient_privilege'; RETURN NULL; END $$;
CREATE TRIGGER nomination_history_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON election.nomination_history FOR EACH STATEMENT EXECUTE FUNCTION election.reject_mutation();
CREATE TRIGGER config_history_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON election.config_history FOR EACH STATEMENT EXECUTE FUNCTION election.reject_mutation();

-- A nomination status change is accepted only if its append-only history row is
-- inserted in the same transaction before the status update.
CREATE OR REPLACE FUNCTION election.require_nomination_status_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status IS DISTINCT FROM OLD.status AND NOT EXISTS (
   SELECT 1 FROM election.nomination_history h
   WHERE h.nomination_id = NEW.id AND h.from_status = OLD.status AND h.to_status = NEW.status
     AND btrim(h.reason) <> ''
 ) THEN
   RAISE EXCEPTION 'A nomination status change requires a reasoned nomination_history record' USING ERRCODE = 'check_violation';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER nomination_status_history_required BEFORE UPDATE OF status ON election.nomination
FOR EACH ROW EXECUTE FUNCTION election.require_nomination_status_history();

-- Every configuration snapshot/version must be written to immutable history in
-- the same transaction before it becomes the active configuration.
CREATE OR REPLACE FUNCTION election.require_config_history() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NOT EXISTS (
   SELECT 1 FROM election.config_history h
   WHERE h.election_id = NEW.election_id AND h.config_version = NEW.version
     AND h.settings_snapshot = NEW.settings AND h.changed_by = NEW.updated_by
 ) THEN
   RAISE EXCEPTION 'Election configuration changes require a matching config_history snapshot' USING ERRCODE = 'check_violation';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER election_config_history_required BEFORE INSERT OR UPDATE ON election.election_config
FOR EACH ROW EXECUTE FUNCTION election.require_config_history();
CREATE TRIGGER participation_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON voting.participation FOR EACH STATEMENT EXECUTE FUNCTION election.reject_mutation();
CREATE TRIGGER ballot_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON voting.ballot FOR EACH STATEMENT EXECUTE FUNCTION election.reject_mutation();
CREATE TRIGGER result_version_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON audit.result_version FOR EACH STATEMENT EXECUTE FUNCTION election.reject_mutation();
CREATE TRIGGER audit_event_immutable BEFORE UPDATE OR DELETE OR TRUNCATE ON audit.audit_event FOR EACH STATEMENT EXECUTE FUNCTION election.reject_mutation();

-- Append-only hash chain. Hashes are computed by PostgreSQL under a transaction-scoped advisory lock.
CREATE OR REPLACE FUNCTION audit.chain_audit_event() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, audit AS $$
DECLARE previous bytea; payload text;
BEGIN
 PERFORM pg_advisory_xact_lock(78231451);
 SELECT hash INTO previous FROM audit.audit_event ORDER BY id DESC LIMIT 1;
 NEW.prev_hash := previous;
 payload := concat_ws('|', NEW.id::text, NEW.at::text, NEW.actor, NEW.action, COALESCE(NEW.target,''), NEW.outcome, COALESCE(NEW.correlation_ref,''), COALESCE(encode(previous,'hex'),''));
 NEW.hash := public.digest(convert_to(payload,'UTF8'),'sha256');
 RETURN NEW;
END $$;
CREATE TRIGGER audit_event_chain BEFORE INSERT ON audit.audit_event FOR EACH ROW EXECUTE FUNCTION audit.chain_audit_event();

-- Token state can be consumed/revoked/expired once; no transition out of a terminal state.
CREATE OR REPLACE FUNCTION election.enforce_token_state_transition() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status = OLD.status THEN RETURN NEW; END IF;
 IF OLD.status <> 'ISSUED' THEN
   RAISE EXCEPTION 'A redeemed or revoked access token cannot be reused or reactivated' USING ERRCODE = 'check_violation';
 END IF;
 IF NEW.status = 'CONSUMED' THEN
   IF NEW.consumed_at IS NULL OR NEW.expires_at <= now() THEN
     RAISE EXCEPTION 'An expired token cannot be consumed' USING ERRCODE = 'check_violation';
   END IF;
 ELSIF NEW.status IN ('REVOKED','EXPIRED') THEN
   IF NEW.consumed_at IS NOT NULL THEN
     RAISE EXCEPTION 'A non-consumed token cannot have consumed_at set' USING ERRCODE = 'check_violation';
   END IF;
 ELSE
   RAISE EXCEPTION 'Invalid access-token state transition' USING ERRCODE = 'check_violation';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER access_token_state_transition BEFORE UPDATE OF status ON election.access_token
FOR EACH ROW EXECUTE FUNCTION election.enforce_token_state_transition();

CREATE OR REPLACE FUNCTION election.enforce_token_immutable_fields() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.id IS DISTINCT FROM OLD.id
    OR NEW.election_id IS DISTINCT FROM OLD.election_id
    OR NEW.contest_id IS DISTINCT FROM OLD.contest_id
    OR NEW.user_id IS DISTINCT FROM OLD.user_id
    OR NEW.purpose IS DISTINCT FROM OLD.purpose
    OR NEW.token_hash IS DISTINCT FROM OLD.token_hash
    OR NEW.issued_by IS DISTINCT FROM OLD.issued_by
    OR NEW.issued_at IS DISTINCT FROM OLD.issued_at
    OR NEW.expires_at IS DISTINCT FROM OLD.expires_at
    OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
   RAISE EXCEPTION 'Access-token identity and scope fields are immutable' USING ERRCODE = 'insufficient_privilege';
 END IF;
 IF OLD.status <> 'ISSUED' AND
    (NEW.status IS DISTINCT FROM OLD.status OR NEW.consumed_at IS DISTINCT FROM OLD.consumed_at
     OR NEW.consumption_ref IS DISTINCT FROM OLD.consumption_ref) THEN
   RAISE EXCEPTION 'A terminal access token cannot be changed' USING ERRCODE = 'check_violation';
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER access_token_immutable_fields BEFORE UPDATE ON election.access_token
FOR EACH ROW EXECUTE FUNCTION election.enforce_token_immutable_fields();

-- The voter reference is checked here but is deliberately not a foreign key on participation.
-- No ballot row receives the voter reference, token ID, or identifying timestamp.
CREATE OR REPLACE FUNCTION voting.enforce_participation_eligibility() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, voting, election, iam AS $$
DECLARE eid uuid; est election."ElectionState"; opens_at timestamptz; closes_at timestamptz;
BEGIN
 SELECT e.id, e.state, e.voting_open, e.voting_close
   INTO eid, est, opens_at, closes_at
   FROM election.contest c JOIN election.election e ON e.id = c.election_id
  WHERE c.id = NEW.contest_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Unknown contest' USING ERRCODE = 'foreign_key_violation'; END IF;
 IF est <> 'OPEN' OR now() < opens_at OR now() >= closes_at THEN
   RAISE EXCEPTION 'Voting is not open for this contest' USING ERRCODE = 'check_violation';
 END IF;
 IF NOT EXISTS (
   SELECT 1 FROM iam.user_account ua
   WHERE ua.id = NEW.voter_ref AND ua.status = 'ACTIVE' AND ua.deleted_at IS NULL
 ) THEN RAISE EXCEPTION 'Voter account is not active' USING ERRCODE = 'check_violation'; END IF;
 IF NOT EXISTS (
   SELECT 1 FROM iam.institution_affiliation ia
   WHERE ia.user_id = NEW.voter_ref AND ia.verification_status = 'VERIFIED'
     AND ia.valid_from <= now() AND (ia.valid_until IS NULL OR ia.valid_until > now())
     AND ia.verified_at IS NOT NULL
 ) THEN RAISE EXCEPTION 'Current verified institutional affiliation is required' USING ERRCODE = 'check_violation'; END IF;
 IF NOT EXISTS (
   SELECT 1 FROM election.voter_eligibility ve
   WHERE ve.contest_id = NEW.contest_id AND ve.election_id = eid
     AND ve.voter_ref = NEW.voter_ref AND ve.status = 'ACTIVE'
 ) THEN RAISE EXCEPTION 'Voter is not eligible for this contest' USING ERRCODE = 'check_violation'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER participation_eligibility BEFORE INSERT ON voting.participation
FOR EACH ROW EXECUTE FUNCTION voting.enforce_participation_eligibility();

-- Encrypted ballot inserts must be for an open contest and use its active public-key version.
CREATE OR REPLACE FUNCTION voting.enforce_ballot_window_and_key() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, voting, election AS $$
DECLARE eid uuid; est election."ElectionState"; opens_at timestamptz; closes_at timestamptz;
BEGIN
 SELECT e.id, e.state, e.voting_open, e.voting_close
   INTO eid, est, opens_at, closes_at
   FROM election.contest c JOIN election.election e ON e.id = c.election_id
  WHERE c.id = NEW.contest_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Unknown contest' USING ERRCODE = 'foreign_key_violation'; END IF;
 IF est <> 'OPEN' OR now() < opens_at OR now() >= closes_at THEN
   RAISE EXCEPTION 'Ballots cannot be inserted outside the approved voting window' USING ERRCODE = 'check_violation';
 END IF;
 IF NOT EXISTS (
   SELECT 1 FROM election.election_key k
   WHERE k.election_id = eid AND k.key_version = NEW.key_version AND k.status = 'ACTIVE'
 ) THEN RAISE EXCEPTION 'Ballot encryption key version is not active for this election' USING ERRCODE = 'check_violation'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER ballot_window_and_key BEFORE INSERT ON voting.ballot
FOR EACH ROW EXECUTE FUNCTION voting.enforce_ballot_window_and_key();

-- A plan is stored on its existing nomination record so plan review and
-- nomination approval remain separate statuses without duplicating plan data.
CREATE OR REPLACE FUNCTION election.enforce_nomination_plan_qualification() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, election AS $$
DECLARE eid uuid;
BEGIN
 IF TG_OP = 'UPDATE'
    AND OLD.plan_status IS NOT NULL AND NEW.plan_status IS NOT NULL
    AND NEW.qualification_id IS NOT DISTINCT FROM OLD.qualification_id
    AND NEW.submission_token_id IS NOT DISTINCT FROM OLD.submission_token_id
    AND NEW.plan_submitted_at IS NOT DISTINCT FROM OLD.plan_submitted_at
    AND NEW.manifesto IS NOT DISTINCT FROM OLD.manifesto
    AND NEW.plan_title IS NOT DISTINCT FROM OLD.plan_title
    AND NEW.applicant_ref IS NOT DISTINCT FROM OLD.applicant_ref
    AND NEW.contest_id IS NOT DISTINCT FROM OLD.contest_id THEN
   RETURN NEW;
 END IF;
 IF NEW.plan_status IS NULL AND NEW.plan_submitted_at IS NULL THEN RETURN NEW; END IF;
 IF NEW.plan_status IS NULL OR NEW.plan_submitted_at IS NULL OR NEW.qualification_id IS NULL
    OR NEW.submission_token_id IS NULL OR NEW.plan_title IS NULL OR NEW.manifesto IS NULL THEN
   RAISE EXCEPTION 'Plan submission requires a title, content, qualification, token and submitted timestamp' USING ERRCODE = 'check_violation';
 END IF;
 SELECT e.id INTO eid FROM election.contest c JOIN election.election e ON e.id = c.election_id
 WHERE c.id = NEW.contest_id;
 IF NOT FOUND THEN RAISE EXCEPTION 'Unknown nomination contest' USING ERRCODE = 'foreign_key_violation'; END IF;
 IF NOT EXISTS (
   SELECT 1 FROM election.candidature_qualification q
   WHERE q.id = NEW.qualification_id AND q.candidate_user_id = NEW.applicant_ref
     AND q.election_id = eid AND q.contest_id = NEW.contest_id
     AND q.qualification_status = 'QUALIFIED'
     AND (q.valid_until IS NULL OR q.valid_until > now())
 ) THEN RAISE EXCEPTION 'A current qualification for this exact election and contest is required' USING ERRCODE = 'check_violation'; END IF;
 IF NOT EXISTS (
   SELECT 1 FROM election.access_token t
   WHERE t.id = NEW.submission_token_id AND t.user_id = NEW.applicant_ref
     AND t.election_id = eid AND t.contest_id = NEW.contest_id
     AND t.purpose = 'PLAN_SUBMISSION' AND t.status = 'CONSUMED'
     AND t.consumed_at IS NOT NULL AND t.expires_at > t.consumed_at
     AND t.consumption_ref = NEW.id
 ) THEN RAISE EXCEPTION 'A matching consumed plan-submission token is required' USING ERRCODE = 'check_violation'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER nomination_plan_qualification
BEFORE INSERT OR UPDATE OF qualification_id, submission_token_id, plan_status, plan_submitted_at,
  manifesto, plan_title, applicant_ref, contest_id ON election.nomination
FOR EACH ROW EXECUTE FUNCTION election.enforce_nomination_plan_qualification();

-- Tokens are never stored in plaintext; callers store only a cryptographic hash.

-- Least-privilege role provisioning. Deployment role must be allowed to CREATE ROLE.
DO $$
BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'uems_app') THEN CREATE ROLE uems_app NOLOGIN; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'uems_voting') THEN CREATE ROLE uems_voting NOLOGIN; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'uems_counting') THEN CREATE ROLE uems_counting NOLOGIN; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'uems_audit_writer') THEN CREATE ROLE uems_audit_writer NOLOGIN; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'uems_reporting') THEN CREATE ROLE uems_reporting NOLOGIN; END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'uems_auditor') THEN CREATE ROLE uems_auditor NOLOGIN; END IF;
END $$;
REVOKE ALL ON SCHEMA iam, election, voting, audit FROM PUBLIC;
GRANT USAGE ON SCHEMA iam, election TO uems_app;
GRANT USAGE ON SCHEMA election, voting TO uems_voting;
GRANT USAGE ON SCHEMA election, voting, audit TO uems_counting;
GRANT USAGE ON SCHEMA audit TO uems_audit_writer, uems_reporting, uems_auditor;
GRANT SELECT, INSERT, UPDATE ON iam.user_account, iam.registration_request, iam.session, iam.user_role, iam.institution_affiliation TO uems_app;
GRANT SELECT ON iam.role, iam.permission, iam.role_permission TO uems_app;
GRANT SELECT, INSERT, UPDATE ON election.election, election.contest, election.import_batch, election.voter_eligibility, election.nomination, election.nomination_document, election.approval, election.lock_exception, election.complaint_incident, election.notification, election.access_token, election.candidature_qualification, election.election_config, election.election_key, election.key_custodian TO uems_app;
GRANT SELECT, INSERT ON election.config_history TO uems_app;
GRANT SELECT, INSERT ON election.nomination_history TO uems_app;
GRANT SELECT ON election.election, election.contest, election.voter_eligibility TO uems_voting;
GRANT SELECT, UPDATE ON election.access_token TO uems_voting;
GRANT SELECT, INSERT ON voting.participation, voting.ballot TO uems_voting;
GRANT SELECT ON election.election, election.contest, election.election_key, voting.ballot TO uems_counting;
GRANT SELECT, INSERT ON audit.result_version, audit.audit_event TO uems_counting;
GRANT INSERT ON audit.audit_event TO uems_audit_writer;
GRANT SELECT ON audit.result_version TO uems_auditor;
GRANT SELECT ON audit.audit_event TO uems_auditor;
CREATE OR REPLACE VIEW election.public_election_notice AS
 SELECT id, title, description, type, timezone, state, nomination_open, nomination_close, voting_open, voting_close
 FROM election.election WHERE state IN ('SCHEDULED','OPEN','CLOSED','PUBLISHED','ARCHIVED');
CREATE OR REPLACE VIEW audit.published_result_summary AS
 SELECT id, contest_id, version, totals, counting_method, ballots_counted, published_at
 FROM audit.result_version WHERE status = 'PUBLISHED';
GRANT SELECT ON election.public_election_notice TO uems_reporting;
GRANT SELECT ON audit.published_result_summary TO uems_reporting;
REVOKE ALL ON voting.ballot FROM uems_app, uems_audit_writer, uems_reporting, uems_auditor;
REVOKE ALL ON voting.participation FROM uems_app, uems_audit_writer, uems_reporting, uems_auditor;
