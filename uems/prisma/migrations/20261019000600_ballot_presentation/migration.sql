-- Public candidate profiles expose only approved nominations during a published election lifecycle.
-- Ballot participation remains inaccessible to the general application role; the function
-- returns only whether the current transaction-local identity has participated in a contest.

CREATE POLICY nomination_approved_candidate_public_select
  ON election.nomination
  FOR SELECT
  TO uems_app
  USING (
    status = 'APPROVED'
    AND EXISTS (
      SELECT 1
      FROM election.contest c
      JOIN election.election e ON e.id = c.election_id
      WHERE c.id = nomination.contest_id
        AND e.state IN ('SCHEDULED', 'OPEN', 'CLOSED', 'RESULTS_PENDING', 'APPROVED', 'PUBLISHED', 'ARCHIVED')
    )
  );

GRANT USAGE ON SCHEMA voting TO uems_app;

CREATE OR REPLACE FUNCTION voting.has_participated(p_contest_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, voting
AS $$
DECLARE
  current_user_id uuid;
BEGIN
  current_user_id := NULLIF(current_setting('uems.user_id', true), '')::uuid;
  IF current_user_id IS NULL OR p_contest_id IS NULL THEN
    RETURN false;
  END IF;
  RETURN EXISTS (
    SELECT 1
    FROM voting.participation p
    WHERE p.contest_id = p_contest_id
      AND p.voter_ref = current_user_id
  );
END;
$$;

REVOKE ALL ON FUNCTION voting.has_participated(uuid) FROM PUBLIC;
-- The function owner is the restricted voting role so FORCE RLS still limits its read
-- to the transaction-local voter identity via participation_voter_select.
GRANT CREATE ON SCHEMA voting TO uems_voting;
ALTER FUNCTION voting.has_participated(uuid) OWNER TO uems_voting;
REVOKE CREATE ON SCHEMA voting FROM uems_voting;
GRANT EXECUTE ON FUNCTION voting.has_participated(uuid) TO uems_app;
