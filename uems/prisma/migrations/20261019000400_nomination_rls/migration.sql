-- RLS write boundaries for the documented nomination and qualification workflows.
-- All write policies require transaction-local identity and scope set by trusted server code.

ALTER TABLE election.nomination_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE election.nomination_history FORCE ROW LEVEL SECURITY;

CREATE POLICY nomination_applicant_insert
  ON election.nomination
  FOR INSERT
  TO uems_app
  WITH CHECK (
    applicant_ref = NULLIF(current_setting('uems.user_id', true), '')::uuid
    AND current_setting('uems.can_submit_nomination', true) = 'true'
    AND status = 'DRAFT'
  );

CREATE POLICY nomination_applicant_update
  ON election.nomination
  FOR UPDATE
  TO uems_app
  USING (
    applicant_ref = NULLIF(current_setting('uems.user_id', true), '')::uuid
    AND current_setting('uems.can_submit_nomination', true) = 'true'
    AND status IN ('DRAFT', 'NEEDS_CORRECTION')
  )
  WITH CHECK (
    applicant_ref = NULLIF(current_setting('uems.user_id', true), '')::uuid
    AND current_setting('uems.can_submit_nomination', true) = 'true'
    AND status IN ('DRAFT', 'NEEDS_CORRECTION', 'SUBMITTED')
  );

CREATE POLICY nomination_reviewer_update
  ON election.nomination
  FOR UPDATE
  TO uems_app
  USING (
    current_setting('uems.can_review_nominations', true) = 'true'
    AND status IN ('SUBMITTED', 'UNDER_REVIEW')
    AND EXISTS (
      SELECT 1 FROM election.contest c
      WHERE c.id = nomination.contest_id
        AND c.election_id::text = ANY(
          COALESCE(string_to_array(NULLIF(current_setting('uems.election_ids', true), ''), ','), ARRAY[]::text[])
        )
    )
  )
  WITH CHECK (
    current_setting('uems.can_review_nominations', true) = 'true'
    AND status IN ('UNDER_REVIEW', 'APPROVED', 'REJECTED', 'NEEDS_CORRECTION')
    AND EXISTS (
      SELECT 1 FROM election.contest c
      WHERE c.id = nomination.contest_id
        AND c.election_id::text = ANY(
          COALESCE(string_to_array(NULLIF(current_setting('uems.election_ids', true), ''), ','), ARRAY[]::text[])
        )
    )
  );

CREATE POLICY nomination_history_applicant_select
  ON election.nomination_history
  FOR SELECT
  TO uems_app
  USING (
    EXISTS (
      SELECT 1 FROM election.nomination n
      WHERE n.id = nomination_history.nomination_id
        AND n.applicant_ref = NULLIF(current_setting('uems.user_id', true), '')::uuid
    )
  );

CREATE POLICY nomination_history_reviewer_select
  ON election.nomination_history
  FOR SELECT
  TO uems_app
  USING (
    current_setting('uems.can_review_nominations', true) = 'true'
    AND EXISTS (
      SELECT 1
      FROM election.nomination n
      JOIN election.contest c ON c.id = n.contest_id
      WHERE n.id = nomination_history.nomination_id
        AND c.election_id::text = ANY(
          COALESCE(string_to_array(NULLIF(current_setting('uems.election_ids', true), ''), ','), ARRAY[]::text[])
        )
    )
  );

CREATE POLICY nomination_history_applicant_submit
  ON election.nomination_history
  FOR INSERT
  TO uems_app
  WITH CHECK (
    reviewer_id = NULLIF(current_setting('uems.user_id', true), '')::uuid
    AND current_setting('uems.can_submit_nomination', true) = 'true'
    AND (
      (from_status = 'DRAFT' AND to_status = 'SUBMITTED')
      OR (from_status = 'NEEDS_CORRECTION' AND to_status = 'SUBMITTED')
    )
    AND EXISTS (
      SELECT 1 FROM election.nomination n
      WHERE n.id = nomination_history.nomination_id
        AND n.applicant_ref = NULLIF(current_setting('uems.user_id', true), '')::uuid
    )
  );

CREATE POLICY nomination_history_reviewer_insert
  ON election.nomination_history
  FOR INSERT
  TO uems_app
  WITH CHECK (
    reviewer_id = NULLIF(current_setting('uems.user_id', true), '')::uuid
    AND current_setting('uems.can_review_nominations', true) = 'true'
    AND (
      (from_status = 'SUBMITTED' AND to_status = 'UNDER_REVIEW')
      OR (from_status = 'UNDER_REVIEW' AND to_status IN ('APPROVED', 'REJECTED', 'NEEDS_CORRECTION'))
    )
    AND EXISTS (
      SELECT 1
      FROM election.nomination n
      JOIN election.contest c ON c.id = n.contest_id
      WHERE n.id = nomination_history.nomination_id
        AND c.election_id::text = ANY(
          COALESCE(string_to_array(NULLIF(current_setting('uems.election_ids', true), ''), ','), ARRAY[]::text[])
        )
    )
  );

ALTER TABLE election.candidature_qualification ENABLE ROW LEVEL SECURITY;
ALTER TABLE election.candidature_qualification FORCE ROW LEVEL SECURITY;

CREATE POLICY qualification_candidate_select
  ON election.candidature_qualification
  FOR SELECT
  TO uems_app
  USING (
    candidate_user_id = NULLIF(current_setting('uems.user_id', true), '')::uuid
  );

CREATE POLICY qualification_reviewer_select
  ON election.candidature_qualification
  FOR SELECT
  TO uems_app
  USING (
    current_setting('uems.can_review_nominations', true) = 'true'
    AND election_id::text = ANY(
      COALESCE(string_to_array(NULLIF(current_setting('uems.election_ids', true), ''), ','), ARRAY[]::text[])
    )
  );

CREATE POLICY qualification_reviewer_insert
  ON election.candidature_qualification
  FOR INSERT
  TO uems_app
  WITH CHECK (
    current_setting('uems.can_review_nominations', true) = 'true'
    AND election_id::text = ANY(
      COALESCE(string_to_array(NULLIF(current_setting('uems.election_ids', true), ''), ','), ARRAY[]::text[])
    )
    AND qualification_status = 'PENDING'
    AND candidate_user_id <> NULLIF(current_setting('uems.user_id', true), '')::uuid
  );

CREATE POLICY qualification_reviewer_update
  ON election.candidature_qualification
  FOR UPDATE
  TO uems_app
  USING (
    current_setting('uems.can_review_nominations', true) = 'true'
    AND election_id::text = ANY(
      COALESCE(string_to_array(NULLIF(current_setting('uems.election_ids', true), ''), ','), ARRAY[]::text[])
    )
    AND qualification_status = 'PENDING'
  )
  WITH CHECK (
    current_setting('uems.can_review_nominations', true) = 'true'
    AND election_id::text = ANY(
      COALESCE(string_to_array(NULLIF(current_setting('uems.election_ids', true), ''), ','), ARRAY[]::text[])
    )
    AND qualification_status IN ('QUALIFIED', 'REJECTED')
  );
