-- Row-level security for recipient-specific notifications and the voting data boundary.
-- Runtime callers must set transaction-local identity/scope using set_config(..., true).
-- This migration deliberately does not add a second authorization model or bypass the
-- existing role/eligibility checks in the application and domain triggers.

ALTER TABLE election.notification ENABLE ROW LEVEL SECURITY;
ALTER TABLE election.notification FORCE ROW LEVEL SECURITY;

CREATE POLICY notification_recipient_select
  ON election.notification
  FOR SELECT
  TO PUBLIC
  USING (
    recipient_ref = NULLIF(current_setting('uems.user_id', true), '')::uuid
  );

CREATE POLICY notification_recipient_insert
  ON election.notification
  FOR INSERT
  TO PUBLIC
  WITH CHECK (
    recipient_ref = NULLIF(current_setting('uems.user_id', true), '')::uuid
  );

-- Participation is identifiable and must remain separate from ballot contents.
-- Only the dedicated voting database role may access it, and only for the authenticated
-- voter set transaction-locally by the trusted server-side voting handler.
ALTER TABLE voting.participation ENABLE ROW LEVEL SECURITY;
ALTER TABLE voting.participation FORCE ROW LEVEL SECURITY;

CREATE POLICY participation_voter_select
  ON voting.participation
  FOR SELECT
  TO uems_voting
  USING (
    voter_ref = NULLIF(current_setting('uems.user_id', true), '')::uuid
  );

CREATE POLICY participation_voter_insert
  ON voting.participation
  FOR INSERT
  TO uems_voting
  WITH CHECK (
    voter_ref = NULLIF(current_setting('uems.user_id', true), '')::uuid
    AND EXISTS (
      SELECT 1
      FROM election.contest c
      JOIN election.election e ON e.id = c.election_id
      JOIN election.voter_eligibility ve
        ON ve.contest_id = c.id AND ve.election_id = e.id
      WHERE c.id = participation.contest_id
        AND ve.voter_ref = participation.voter_ref
        AND ve.status = 'ACTIVE'
        AND e.state = 'OPEN'
        AND e.voting_open <= now()
        AND e.voting_close > now()
    )
  );

-- Ballots contain encrypted choices and intentionally contain no voter identifier.
-- Voters can insert only for the currently authorized contest. Counting access is
-- restricted to a contest selected by the trusted counting service.
ALTER TABLE voting.ballot ENABLE ROW LEVEL SECURITY;
ALTER TABLE voting.ballot FORCE ROW LEVEL SECURITY;

CREATE POLICY ballot_voting_insert
  ON voting.ballot
  FOR INSERT
  TO uems_voting
  WITH CHECK (
    contest_id = NULLIF(current_setting('uems.contest_id', true), '')::uuid
    AND EXISTS (
      SELECT 1
      FROM election.contest c
      JOIN election.election e ON e.id = c.election_id
      WHERE c.id = voting.ballot.contest_id
        AND e.state = 'OPEN'
        AND e.voting_open <= now()
        AND e.voting_close > now()
    )
  );

CREATE POLICY ballot_counting_select
  ON voting.ballot
  FOR SELECT
  TO uems_counting
  USING (
    contest_id = NULLIF(current_setting('uems.contest_id', true), '')::uuid
  );

-- Avoid accidental UPDATE/DELETE access through RLS even if grants are widened later:
-- no such policies are defined for participation or ballots.


-- Voter-roll rows are personal eligibility records. Users can read their own
-- records; authorized election staff can read/manage only explicitly scoped rolls.
ALTER TABLE election.voter_eligibility ENABLE ROW LEVEL SECURITY;
ALTER TABLE election.voter_eligibility FORCE ROW LEVEL SECURITY;

CREATE POLICY voter_eligibility_self_select
  ON election.voter_eligibility
  FOR SELECT
  TO PUBLIC
  USING (
    voter_ref = NULLIF(current_setting('uems.user_id', true), '')::uuid
  );

CREATE POLICY voter_eligibility_manager_select
  ON election.voter_eligibility
  FOR SELECT
  TO PUBLIC
  USING (
    current_setting('uems.can_manage_voter_roll', true) = 'true'
    AND election_id::text = ANY(
      COALESCE(string_to_array(NULLIF(current_setting('uems.election_ids', true), ''), ','), ARRAY[]::text[])
    )
  );

CREATE POLICY voter_eligibility_manager_insert
  ON election.voter_eligibility
  FOR INSERT
  TO PUBLIC
  WITH CHECK (
    current_setting('uems.can_manage_voter_roll', true) = 'true'
    AND election_id::text = ANY(
      COALESCE(string_to_array(NULLIF(current_setting('uems.election_ids', true), ''), ','), ARRAY[]::text[])
    )
  );

CREATE POLICY voter_eligibility_manager_update
  ON election.voter_eligibility
  FOR UPDATE
  TO PUBLIC
  USING (
    current_setting('uems.can_manage_voter_roll', true) = 'true'
    AND election_id::text = ANY(
      COALESCE(string_to_array(NULLIF(current_setting('uems.election_ids', true), ''), ','), ARRAY[]::text[])
    )
  )
  WITH CHECK (
    current_setting('uems.can_manage_voter_roll', true) = 'true'
    AND election_id::text = ANY(
      COALESCE(string_to_array(NULLIF(current_setting('uems.election_ids', true), ''), ','), ARRAY[]::text[])
    )
  );

-- Nomination content is private to its applicant unless the current request has
-- an explicit nomination-review permission and the matching election scope.
ALTER TABLE election.nomination ENABLE ROW LEVEL SECURITY;
ALTER TABLE election.nomination FORCE ROW LEVEL SECURITY;

CREATE POLICY nomination_applicant_select
  ON election.nomination
  FOR SELECT
  TO PUBLIC
  USING (
    applicant_ref = NULLIF(current_setting('uems.user_id', true), '')::uuid
  );

CREATE POLICY nomination_reviewer_select
  ON election.nomination
  FOR SELECT
  TO PUBLIC
  USING (
    current_setting('uems.can_review_nominations', true) = 'true'
    AND (
      current_setting('uems.global_election_review', true) = 'true'
      OR EXISTS (
        SELECT 1
        FROM election.contest c
        WHERE c.id = nomination.contest_id
          AND c.election_id::text = ANY(
            COALESCE(string_to_array(NULLIF(current_setting('uems.election_ids', true), ''), ','), ARRAY[]::text[])
          )
      )
    )
  );

-- Mutations intentionally have no general nomination RLS policy yet: the
-- documented nomination workflow must implement explicit transition, history,
-- qualification and one-time-token checks before applicant/reviewer writes.
