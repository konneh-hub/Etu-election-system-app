-- Preserve least-privilege behavior for roles scoped to a single contest.
-- These policies complement the election-scope policies in 004.

CREATE POLICY nomination_reviewer_contest_select
  ON election.nomination
  FOR SELECT
  TO uems_app
  USING (
    current_setting('uems.can_review_nominations', true) = 'true'
    AND contest_id::text = NULLIF(current_setting('uems.contest_id', true), '')
  );

CREATE POLICY nomination_reviewer_contest_update
  ON election.nomination
  FOR UPDATE
  TO uems_app
  USING (
    current_setting('uems.can_review_nominations', true) = 'true'
    AND contest_id::text = NULLIF(current_setting('uems.contest_id', true), '')
    AND status IN ('SUBMITTED', 'UNDER_REVIEW')
  )
  WITH CHECK (
    current_setting('uems.can_review_nominations', true) = 'true'
    AND contest_id::text = NULLIF(current_setting('uems.contest_id', true), '')
    AND status IN ('UNDER_REVIEW', 'APPROVED', 'REJECTED', 'NEEDS_CORRECTION')
  );

CREATE POLICY nomination_history_reviewer_contest_select
  ON election.nomination_history
  FOR SELECT
  TO uems_app
  USING (
    current_setting('uems.can_review_nominations', true) = 'true'
    AND EXISTS (
      SELECT 1 FROM election.nomination n
      WHERE n.id = nomination_history.nomination_id
        AND n.contest_id::text = NULLIF(current_setting('uems.contest_id', true), '')
    )
  );

CREATE POLICY nomination_history_reviewer_contest_insert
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
      SELECT 1 FROM election.nomination n
      WHERE n.id = nomination_history.nomination_id
        AND n.contest_id::text = NULLIF(current_setting('uems.contest_id', true), '')
    )
  );

CREATE POLICY qualification_reviewer_contest_select
  ON election.candidature_qualification
  FOR SELECT
  TO uems_app
  USING (
    current_setting('uems.can_review_nominations', true) = 'true'
    AND contest_id::text = NULLIF(current_setting('uems.contest_id', true), '')
  );

CREATE POLICY qualification_reviewer_contest_insert
  ON election.candidature_qualification
  FOR INSERT
  TO uems_app
  WITH CHECK (
    current_setting('uems.can_review_nominations', true) = 'true'
    AND contest_id::text = NULLIF(current_setting('uems.contest_id', true), '')
    AND qualification_status = 'PENDING'
    AND candidate_user_id <> NULLIF(current_setting('uems.user_id', true), '')::uuid
  );

CREATE POLICY qualification_reviewer_contest_update
  ON election.candidature_qualification
  FOR UPDATE
  TO uems_app
  USING (
    current_setting('uems.can_review_nominations', true) = 'true'
    AND contest_id::text = NULLIF(current_setting('uems.contest_id', true), '')
    AND qualification_status = 'PENDING'
  )
  WITH CHECK (
    current_setting('uems.can_review_nominations', true) = 'true'
    AND contest_id::text = NULLIF(current_setting('uems.contest_id', true), '')
    AND qualification_status IN ('QUALIFIED', 'REJECTED')
  );
