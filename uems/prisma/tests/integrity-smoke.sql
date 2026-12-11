-- Run after migrations against a disposable/test PostgreSQL database.
-- This verifies critical schema boundaries without inserting production data.
DO $uems_test$
DECLARE
  missing text;
BEGIN
  IF current_setting('server_version_num')::integer < 160000 THEN
    RAISE EXCEPTION 'UEMS database target is PostgreSQL 16 or later';
  END IF;

  SELECT string_agg(required_schema, ', ')
    INTO missing
    FROM (VALUES ('iam'), ('election'), ('voting'), ('audit')) AS required(required_schema)
   WHERE NOT EXISTS (SELECT 1 FROM information_schema.schemata s WHERE s.schema_name = required_schema);
  IF missing IS NOT NULL THEN RAISE EXCEPTION 'Missing required schema(s): %', missing; END IF;

  IF (SELECT count(*) FROM pg_tables WHERE schemaname IN ('iam','election','voting','audit')) <> 29 THEN
    RAISE EXCEPTION 'Expected the 29 documented persistent tables across the four UEMS schemas';
  END IF;
  IF to_regclass('election.candidate_plan') IS NOT NULL OR to_regclass('election.voter_staging') IS NOT NULL THEN
    RAISE EXCEPTION 'Do not add duplicate plan/staging tables outside the documented 29-table model';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint c
    JOIN pg_class t ON t.oid = c.conrelid
    JOIN pg_namespace n ON n.oid = t.relnamespace
    WHERE n.nspname = 'voting' AND t.relname = 'participation' AND c.contype = 'p'
      AND (SELECT count(*) FROM unnest(c.conkey) k(attnum)) = 2
  ) THEN
    RAISE EXCEPTION 'participation must have a composite primary key (contest_id, voter_ref)';
  END IF;

  SELECT a.attname INTO missing
  FROM pg_attribute a
  JOIN pg_class t ON t.oid = a.attrelid
  JOIN pg_namespace n ON n.oid = t.relnamespace
  WHERE n.nspname = 'voting' AND t.relname = 'ballot'
    AND a.attnum > 0 AND NOT a.attisdropped
    AND a.attname IN ('voter_ref','user_id','token_id','created_at','at')
  LIMIT 1;
  IF missing IS NOT NULL THEN
    RAISE EXCEPTION 'Ballot secrecy violation: voting.ballot contains forbidden identity/timing column %', missing;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'participation_immutable' AND NOT tgisinternal) THEN
    RAISE EXCEPTION 'Missing immutable participation trigger';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'ballot_immutable' AND NOT tgisinternal) THEN
    RAISE EXCEPTION 'Missing immutable ballot trigger';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'result_version_transition_guard' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'result_version_delete_guard' AND NOT tgisinternal)
     OR NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'result_version_truncate_guard' AND NOT tgisinternal) THEN
    RAISE EXCEPTION 'Result versions must have guarded status transitions and immutable deletion protection';
  END IF;
  IF NOT has_table_privilege('uems_app', 'audit.result_version', 'UPDATE') THEN
    RAISE EXCEPTION 'Application role cannot advance guarded result workflow metadata';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'election_state_transition' AND NOT tgisinternal) THEN
    RAISE EXCEPTION 'Missing election-state transition trigger';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname = 'audit_event_chain' AND NOT tgisinternal) THEN
    RAISE EXCEPTION 'Missing audit hash-chain trigger';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_views WHERE schemaname = 'audit' AND viewname = 'published_result_summary') THEN
    RAISE EXCEPTION 'Missing published-results reporting view';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='iam' AND table_name='user_account' AND column_name='password_hash')
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='iam' AND table_name='user_account' AND column_name='invitation_token_hash')
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='iam' AND table_name='user_account' AND column_name='password_reset_token_hash') THEN
    RAISE EXCEPTION 'Missing documented local-authentication fields on iam.user_account';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='iam' AND table_name='session' AND column_name='absolute_expires_at')
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='iam' AND table_name='session' AND column_name='last_activity_at')
     OR NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='iam' AND table_name='session' AND column_name='revoked_at') THEN
    RAISE EXCEPTION 'Missing bounded-session lifecycle fields';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM iam.role WHERE code='SYSTEM_ADMIN')
     OR NOT EXISTS (SELECT 1 FROM iam.role WHERE code='STUDENT')
     OR NOT EXISTS (SELECT 1 FROM iam.role WHERE code='STAFF')
     OR NOT EXISTS (SELECT 1 FROM iam.role WHERE code='VOTER')
     OR NOT EXISTS (SELECT 1 FROM iam.role WHERE code='CONTENDER') THEN
    RAISE EXCEPTION 'Required UEMS identity/context roles have not been seeded';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM iam.role r JOIN iam.role_permission rp ON rp.role_id=r.id
    JOIN iam.permission p ON p.id=rp.permission_id
    WHERE r.code='VOTER' AND p.code='ballot.cast'
  ) OR NOT EXISTS (
    SELECT 1 FROM iam.role r JOIN iam.role_permission rp ON rp.role_id=r.id
    JOIN iam.permission p ON p.id=rp.permission_id
    WHERE r.code='CONTENDER' AND p.code='nomination.submit'
  ) THEN RAISE EXCEPTION 'Voter/contender permissions are missing'; END IF;
  IF EXISTS (
    SELECT 1 FROM iam.role r JOIN iam.role_permission rp ON rp.role_id=r.id
    JOIN iam.permission p ON p.id=rp.permission_id
    WHERE r.code='SYSTEM_ADMIN' AND p.code IN ('ballot.cast','results.publish')
  ) THEN RAISE EXCEPTION 'System administrator must not inherit voter or result-publication permissions'; END IF;
  IF NOT has_function_privilege('uems_app', 'voting.has_participated(uuid)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Application role must use the non-revealing participation status function';
  END IF;
  IF NOT has_function_privilege('uems_app', 'audit.consume_rate_limit(text,text,integer,integer)', 'EXECUTE') THEN
    RAISE EXCEPTION 'Application role cannot execute the PostgreSQL rate limiter';
  END IF;
  IF has_table_privilege('uems_app', 'audit.audit_event', 'SELECT') THEN
    RAISE EXCEPTION 'Application runtime must not have direct read access to the audit log';
  END IF;

  IF has_table_privilege('uems_counting', 'voting.participation', 'SELECT') THEN
    RAISE EXCEPTION 'Counting role must not read participation/voter identity records';
  END IF;
  IF has_table_privilege('uems_reporting', 'voting.ballot', 'SELECT') THEN
    RAISE EXCEPTION 'Reporting role must not read encrypted ballots';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_class WHERE oid='election.notification'::regclass AND relrowsecurity AND relforcerowsecurity)
     OR NOT EXISTS (SELECT 1 FROM pg_class WHERE oid='voting.participation'::regclass AND relrowsecurity AND relforcerowsecurity)
     OR NOT EXISTS (SELECT 1 FROM pg_class WHERE oid='voting.ballot'::regclass AND relrowsecurity AND relforcerowsecurity)
     OR NOT EXISTS (SELECT 1 FROM pg_class WHERE oid='election.voter_eligibility'::regclass AND relrowsecurity AND relforcerowsecurity)
     OR NOT EXISTS (SELECT 1 FROM pg_class WHERE oid='election.nomination'::regclass AND relrowsecurity AND relforcerowsecurity)
     OR NOT EXISTS (SELECT 1 FROM pg_class WHERE oid='election.nomination_history'::regclass AND relrowsecurity AND relforcerowsecurity)
     OR NOT EXISTS (SELECT 1 FROM pg_class WHERE oid='election.candidature_qualification'::regclass AND relrowsecurity AND relforcerowsecurity) THEN
    RAISE EXCEPTION 'RLS must be enabled and forced on notifications, voter eligibility, nominations, participation and ballots';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='election' AND tablename='notification' AND policyname='notification_recipient_select')
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='voting' AND tablename='participation' AND policyname='participation_voter_insert')
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='voting' AND tablename='ballot' AND policyname='ballot_counting_select')
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='election' AND tablename='voter_eligibility' AND policyname='voter_eligibility_self_select')
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='election' AND tablename='nomination' AND policyname='nomination_applicant_select')
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='election' AND tablename='nomination_history' AND policyname='nomination_history_applicant_submit')
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='election' AND tablename='candidature_qualification' AND policyname='qualification_reviewer_update')
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='election' AND tablename='nomination' AND policyname='nomination_reviewer_contest_update')
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='election' AND tablename='candidature_qualification' AND policyname='qualification_reviewer_contest_update')
     OR NOT EXISTS (SELECT 1 FROM pg_policies WHERE schemaname='election' AND tablename='nomination' AND policyname='nomination_approved_candidate_public_select') THEN
    RAISE EXCEPTION 'Required RLS policies are missing';
  END IF;
  IF has_table_privilege('uems_app', 'voting.ballot', 'SELECT')
     OR has_table_privilege('uems_app', 'voting.participation', 'SELECT') THEN
    RAISE EXCEPTION 'Application role must not directly read ballots or voter participation';
  END IF;

  -- Verify the voting boundary is least-privilege at the database role level,
  -- not only through application authorization.
  IF has_table_privilege('uems_app', 'voting.ballot', 'INSERT')
     OR has_table_privilege('uems_app', 'voting.participation', 'INSERT')
     OR has_table_privilege('uems_app', 'voting.ballot', 'UPDATE')
     OR has_table_privilege('uems_app', 'voting.participation', 'DELETE') THEN
    RAISE EXCEPTION 'General application role has direct ballot/participation write privileges';
  END IF;
  IF NOT has_table_privilege('uems_voting', 'voting.ballot', 'INSERT')
     OR NOT has_table_privilege('uems_voting', 'voting.participation', 'INSERT') THEN
    RAISE EXCEPTION 'Dedicated voting role lacks required ballot submission privileges';
  END IF;
  IF has_table_privilege('uems_voting', 'audit.result_version', 'INSERT')
     OR has_table_privilege('uems_voting', 'audit.result_version', 'UPDATE')
     OR has_table_privilege('uems_counting', 'voting.participation', 'SELECT')
     OR has_table_privilege('uems_reporting', 'voting.ballot', 'SELECT') THEN
    RAISE EXCEPTION 'Voting, counting and reporting roles have crossed data boundaries';
  END IF;
  IF EXISTS (
    SELECT 1 FROM pg_roles
    WHERE rolname IN ('uems_app','uems_voting','uems_counting','uems_reporting','uems_auditor')
      AND (rolsuper OR rolbypassrls)
  ) THEN
    RAISE EXCEPTION 'A runtime/reporting role is superuser or bypasses row-level security';
  END IF;
  IF has_table_privilege('uems_voting', 'voting.ballot', 'UPDATE')
     OR has_table_privilege('uems_voting', 'voting.ballot', 'DELETE')
     OR has_table_privilege('uems_voting', 'voting.participation', 'UPDATE')
     OR has_table_privilege('uems_voting', 'voting.participation', 'DELETE') THEN
    RAISE EXCEPTION 'Voting role must not update or delete accepted ballots/participation';
  END IF;

  RAISE NOTICE 'UEMS database integrity smoke checks passed';
END
$uems_test$;

-- Exercise notification RLS under the actual restricted application role.
BEGIN;
INSERT INTO iam.user_account (id, email, full_name, status) VALUES
  ('00000000-0000-4000-8000-000000000001', 'uems-rls-test-one@example.invalid', 'RLS Test One', 'ACTIVE'),
  ('00000000-0000-4000-8000-000000000002', 'uems-rls-test-two@example.invalid', 'RLS Test Two', 'ACTIVE');
INSERT INTO election.notification (recipient_ref, template) VALUES
  ('00000000-0000-4000-8000-000000000001', 'rls-test'),
  ('00000000-0000-4000-8000-000000000002', 'rls-test');

SET LOCAL ROLE uems_app;
DO $notification_rls_test$
DECLARE
  visible_rows integer;
BEGIN
  SELECT count(*) INTO visible_rows FROM election.notification;
  IF visible_rows <> 0 THEN
    RAISE EXCEPTION 'Notification RLS must fail closed when request identity is missing';
  END IF;

  PERFORM set_config('uems.user_id', '00000000-0000-4000-8000-000000000001', true);
  SELECT count(*) INTO visible_rows FROM election.notification;
  IF visible_rows <> 1 THEN
    RAISE EXCEPTION 'Notification RLS must return only the current recipient rows';
  END IF;

  PERFORM set_config('uems.user_id', '', true);
  SELECT count(*) INTO visible_rows FROM election.notification;
  IF visible_rows <> 0 THEN
    RAISE EXCEPTION 'Clearing transaction-local identity must fail closed';
  END IF;
END
$notification_rls_test$;
RESET ROLE;
ROLLBACK;

-- Exercise result-version transition guards in a rollback-only fixture.
BEGIN;
DO $result_workflow_test$
DECLARE
  requester_id uuid := gen_random_uuid();
  approver_id uuid := gen_random_uuid();
  election_id uuid := gen_random_uuid();
  contest_id uuid := gen_random_uuid();
  result_id uuid := gen_random_uuid();
  approval_id uuid := gen_random_uuid();
  v_published_at timestamptz := now();
BEGIN
  INSERT INTO iam.user_account (id, email, full_name, status)
  VALUES
    (requester_id, 'uems-result-requester-' || requester_id || '@example.invalid', 'Result Workflow Requester', 'ACTIVE'),
    (approver_id, 'uems-result-approver-' || approver_id || '@example.invalid', 'Result Workflow Approver', 'ACTIVE');

  INSERT INTO election.election (id, title, type, timezone, voting_open, voting_close, created_by)
  VALUES (election_id, 'Rollback-only result workflow test', 'SRC', 'Africa/Freetown', now() + interval '1 hour', now() + interval '2 hours', requester_id);

  INSERT INTO election.contest (id, election_id, position)
  VALUES (contest_id, election_id, 'Rollback-only test contest');

  INSERT INTO audit.result_version (id, contest_id, version, totals, counting_method, ballots_counted, status)
  VALUES (result_id, contest_id, 1, '{"candidate-a": 2}'::jsonb, 'FIRST_PAST_THE_POST', 2, 'DRAFT');

  -- Direct jumps must fail closed.
  BEGIN
    UPDATE audit.result_version SET status = 'PUBLISHED', published_at = v_published_at WHERE id = result_id;
    RAISE EXCEPTION 'Invalid DRAFT -> PUBLISHED transition unexpectedly succeeded';
  EXCEPTION WHEN check_violation THEN
    NULL;
  END;

  UPDATE audit.result_version SET status = 'VALIDATED' WHERE id = result_id;

  INSERT INTO election.approval (id, election_id, subject_type, subject_id, requested_by, decision, reason)
  VALUES (approval_id, election_id, 'RESULTS', result_id, requester_id, 'PENDING', 'Rollback-only approval request');

  UPDATE election.approval
     SET decision = 'APPROVED', approved_by = approver_id, reason = 'Independent approval in rollback-only test', decided_at = now()
   WHERE id = approval_id;

  UPDATE audit.result_version
     SET status = 'APPROVED', approved_by = approver_id
   WHERE id = result_id;

  UPDATE audit.result_version
     SET status = 'PUBLISHED', published_at = published_at
   WHERE id = result_id;

  UPDATE audit.result_version SET status = 'SUPERSEDED' WHERE id = result_id;

  BEGIN
    UPDATE audit.result_version SET totals = '{"candidate-a": 999}'::jsonb WHERE id = result_id;
    RAISE EXCEPTION 'Mutation of immutable result totals unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;

  BEGIN
    DELETE FROM audit.result_version WHERE id = result_id;
    RAISE EXCEPTION 'Deletion of result-version evidence unexpectedly succeeded';
  EXCEPTION WHEN insufficient_privilege THEN
    NULL;
  END;
END
$result_workflow_test$;
ROLLBACK;

