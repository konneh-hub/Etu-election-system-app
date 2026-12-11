-- UEMS authentication and authorization extension.
-- Extends existing documented tables; does not introduce a new persistent table.
ALTER TABLE iam.user_account
  ADD COLUMN password_hash text,
  ADD COLUMN invitation_token_hash bytea UNIQUE,
  ADD COLUMN invitation_expires_at timestamptz,
  ADD COLUMN password_reset_token_hash bytea UNIQUE,
  ADD COLUMN password_reset_expires_at timestamptz,
  ADD CONSTRAINT user_account_invitation_pair_check
    CHECK ((invitation_token_hash IS NULL AND invitation_expires_at IS NULL) OR
           (invitation_token_hash IS NOT NULL AND invitation_expires_at IS NOT NULL)),
  ADD CONSTRAINT user_account_password_reset_pair_check
    CHECK ((password_reset_token_hash IS NULL AND password_reset_expires_at IS NULL) OR
           (password_reset_token_hash IS NOT NULL AND password_reset_expires_at IS NOT NULL));

ALTER TABLE iam.session
  ADD COLUMN absolute_expires_at timestamptz,
  ADD COLUMN last_activity_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN revoked_at timestamptz;
UPDATE iam.session SET absolute_expires_at = expires_at + interval '12 hours';
ALTER TABLE iam.session
  ALTER COLUMN absolute_expires_at SET NOT NULL,
  ADD CONSTRAINT session_absolute_expiry_check CHECK (absolute_expires_at > created_at),
  ADD CONSTRAINT session_idle_expiry_check CHECK (expires_at <= absolute_expires_at);
CREATE INDEX session_absolute_expiry_idx ON iam.session(absolute_expires_at);
CREATE INDEX user_account_invitation_expiry_idx ON iam.user_account(invitation_expires_at) WHERE invitation_token_hash IS NOT NULL;
CREATE INDEX user_account_password_reset_expiry_idx ON iam.user_account(password_reset_expires_at) WHERE password_reset_token_hash IS NOT NULL;

-- Documented roles and permission codes. Privileges are explicit and least-privilege:
-- SYSTEM_ADMIN cannot cast votes or approve/publish election results by virtue of being an administrator.
INSERT INTO iam.role (code, name, description) VALUES
 ('SYSTEM_ADMIN', 'System Administrator', 'Manages accounts, access assignments and system-level administration.'),
 ('ELECTION_ADMIN', 'Election Administrator', 'Administers assigned elections and voter-roll workflows.'),
 ('ELECTION_COMMITTEE', 'Election Committee', 'Performs authorized election approvals and oversight.'),
 ('STUDENT', 'Student', 'Verified student identity; election participation is separately scoped.'),
 ('STAFF', 'Staff', 'Verified university staff identity.'),
 ('VOTER', 'Voter', 'Can participate only in an explicitly assigned eligible election or contest.'),
 ('CONTENDER', 'Contender', 'Can manage only an explicitly assigned candidacy/contest context.'),
 ('OBSERVER', 'Observer', 'Read-only scoped election monitoring.'),
 ('AUDITOR', 'Auditor', 'Read-only audit and approved reporting access.'),
 ('SUPPORT_OFFICER', 'Support Officer', 'Provides access support without ballot-choice access.')
ON CONFLICT (code) DO NOTHING;

INSERT INTO iam.permission (code, description) VALUES
 ('account.manage', 'Create and manage user accounts and invitations.'),
 ('role.manage', 'Grant and revoke approved scoped role assignments.'),
 ('registration.review', 'Review access and registration requests.'),
 ('election.create', 'Create election records.'),
 ('election.configure', 'Configure assigned election details before opening.'),
 ('election.approve', 'Approve election configuration and lifecycle decisions.'),
 ('election.open', 'Open an approved election during its voting window.'),
 ('election.close', 'Close an election through the approved workflow.'),
 ('voter_roll.manage', 'Import, reconcile and manage scoped voter eligibility.'),
 ('nomination.submit', 'Submit or manage the current user nomination.'),
 ('nomination.status.read', 'Read the current user nomination status.'),
 ('nomination.review', 'Review and decide nominations in an assigned scope.'),
 ('election.monitor', 'View permitted election status and aggregate turnout.'),
 ('ballot.cast', 'Cast a ballot only for an eligible assigned contest.'),
 ('results.prepare', 'Prepare and validate election result versions.'),
 ('results.approve', 'Approve result versions.'),
 ('results.publish', 'Publish only approved result versions.'),
 ('reports.read', 'Read authorized operational reports.'),
 ('audit.read', 'Read authorized security and audit records.'),
 ('complaints.manage', 'Manage complaints and incidents in an assigned scope.'),
 ('support.manage', 'Handle access support requests without access to ballot choices.')
ON CONFLICT (code) DO NOTHING;

WITH grants(role_code, permission_code) AS (
 VALUES
 ('SYSTEM_ADMIN','account.manage'),
 ('SYSTEM_ADMIN','role.manage'),
 ('SYSTEM_ADMIN','registration.review'),
 ('SYSTEM_ADMIN','audit.read'),
 ('ELECTION_ADMIN','election.create'),
 ('ELECTION_ADMIN','election.configure'),
 ('ELECTION_ADMIN','voter_roll.manage'),
 ('ELECTION_ADMIN','nomination.review'),
 ('ELECTION_ADMIN','election.monitor'),
 ('ELECTION_ADMIN','results.prepare'),
 ('ELECTION_ADMIN','reports.read'),
 ('ELECTION_COMMITTEE','election.approve'),
 ('ELECTION_COMMITTEE','election.open'),
 ('ELECTION_COMMITTEE','election.close'),
 ('ELECTION_COMMITTEE','nomination.review'),
 ('ELECTION_COMMITTEE','results.approve'),
 ('ELECTION_COMMITTEE','results.publish'),
 ('ELECTION_COMMITTEE','complaints.manage'),
 ('VOTER','ballot.cast'),
 ('VOTER','election.monitor'),
 ('VOTER','reports.read'),
 ('CONTENDER','nomination.submit'),
 ('CONTENDER','nomination.status.read'),
 ('OBSERVER','election.monitor'),
 ('OBSERVER','reports.read'),
 ('AUDITOR','audit.read'),
 ('AUDITOR','reports.read'),
 ('SUPPORT_OFFICER','support.manage')
)
INSERT INTO iam.role_permission(role_id, permission_id)
SELECT r.id, p.id FROM grants g
JOIN iam.role r ON r.code = g.role_code
JOIN iam.permission p ON p.code = g.permission_code
ON CONFLICT DO NOTHING;

-- Authentication audit and PostgreSQL-backed throttling use the existing append-only audit log.
GRANT USAGE ON SCHEMA audit TO uems_app;
GRANT INSERT ON audit.audit_event TO uems_app;

-- Atomic PostgreSQL-backed rate limiting without introducing an extra table or
-- granting the runtime application read access to the audit log.
CREATE OR REPLACE FUNCTION audit.consume_rate_limit(
  p_actor text, p_action text, p_limit integer, p_window_seconds integer
) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER
SET search_path = pg_catalog, audit
AS $$
DECLARE attempt_count bigint;
BEGIN
  IF p_actor IS NULL OR length(p_actor) > 180 OR p_action IS NULL OR length(p_action) > 80
     OR p_limit < 1 OR p_window_seconds < 1 OR p_window_seconds > 86400 THEN
    RAISE EXCEPTION 'Invalid rate-limit arguments' USING ERRCODE = 'invalid_parameter_value';
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(p_actor || ':' || p_action, 0));
  SELECT count(*) INTO attempt_count
    FROM audit.audit_event
   WHERE actor = p_actor AND action = p_action AND outcome = 'ALLOWED'
     AND at > now() - make_interval(secs => p_window_seconds);
  IF attempt_count >= p_limit THEN
    RETURN false;
  END IF;
  INSERT INTO audit.audit_event(actor, action, target, outcome)
  VALUES (p_actor, p_action, NULL, 'ALLOWED');
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION audit.consume_rate_limit(text, text, integer, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION audit.consume_rate_limit(text, text, integer, integer) TO uems_app;
