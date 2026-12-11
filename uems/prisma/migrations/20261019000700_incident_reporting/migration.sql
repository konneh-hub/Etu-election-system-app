-- Incident reporting is a required support and election-integrity channel.
-- Preserve existing records while linking new reports to their authenticated reporter.
ALTER TABLE election.complaint_incident ALTER COLUMN election_id DROP NOT NULL;
ALTER TABLE election.complaint_incident ADD COLUMN reported_by uuid REFERENCES iam.user_account(id) ON DELETE RESTRICT;
CREATE INDEX complaint_incident_reporter_created_idx ON election.complaint_incident(reported_by, created_at);

ALTER TABLE election.complaint_incident ENABLE ROW LEVEL SECURITY;
ALTER TABLE election.complaint_incident FORCE ROW LEVEL SECURITY;

CREATE POLICY complaint_reporter_select ON election.complaint_incident
  FOR SELECT TO uems_app
  USING (reported_by = NULLIF(current_setting('uems.user_id', true), '')::uuid);

CREATE POLICY complaint_manager_select ON election.complaint_incident
  FOR SELECT TO uems_app
  USING (
    current_setting('uems.can_manage_complaints', true) = 'true'
    AND (
      current_setting('uems.global_complaint_access', true) = 'true'
      OR (election_id IS NOT NULL AND election_id::text = ANY(
        COALESCE(string_to_array(NULLIF(current_setting('uems.election_ids', true), ''), ','), ARRAY[]::text[])
      ))
    )
  );

CREATE POLICY complaint_reporter_insert ON election.complaint_incident
  FOR INSERT TO uems_app
  WITH CHECK (
    reported_by = NULLIF(current_setting('uems.user_id', true), '')::uuid
    AND owner_id IS NULL
    AND status = 'OPEN'
    AND resolution IS NULL
    AND resolved_at IS NULL
  );

CREATE POLICY complaint_manager_update ON election.complaint_incident
  FOR UPDATE TO uems_app
  USING (
    current_setting('uems.can_manage_complaints', true) = 'true'
    AND (
      current_setting('uems.global_complaint_access', true) = 'true'
      OR (election_id IS NOT NULL AND election_id::text = ANY(
        COALESCE(string_to_array(NULLIF(current_setting('uems.election_ids', true), ''), ','), ARRAY[]::text[])
      ))
    )
  )
  WITH CHECK (
    current_setting('uems.can_manage_complaints', true) = 'true'
    AND (
      current_setting('uems.global_complaint_access', true) = 'true'
      OR (election_id IS NOT NULL AND election_id::text = ANY(
        COALESCE(string_to_array(NULLIF(current_setting('uems.election_ids', true), ''), ','), ARRAY[]::text[])
      ))
    )
  );

-- No delete policy: incident records remain available for audit and retention.
