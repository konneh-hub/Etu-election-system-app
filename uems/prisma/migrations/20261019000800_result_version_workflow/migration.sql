-- Allow only controlled result lifecycle transitions while keeping tally data immutable.
-- Result totals, contest, version, method and count are never mutable after insertion.

DROP TRIGGER IF EXISTS result_version_immutable ON audit.result_version;

CREATE OR REPLACE FUNCTION audit.enforce_result_version_transition()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = pg_catalog, audit, election
AS $$
BEGIN
  IF TG_OP IN ('DELETE', 'TRUNCATE') THEN
    RAISE EXCEPTION 'Result versions cannot be deleted or truncated'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF (NEW.id, NEW.contest_id, NEW.version, NEW.totals, NEW.counting_method,
      NEW.ballots_counted, NEW.created_at)
     IS DISTINCT FROM
     (OLD.id, OLD.contest_id, OLD.version, OLD.totals, OLD.counting_method,
      OLD.ballots_counted, OLD.created_at) THEN
    RAISE EXCEPTION 'Result tally data and version identity are immutable'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF OLD.status = 'DRAFT' AND NEW.status = 'VALIDATED' THEN
    IF NEW.approved_by IS NOT NULL OR NEW.published_at IS NOT NULL THEN
      RAISE EXCEPTION 'A validated result cannot already be approved or published'
        USING ERRCODE = 'check_violation';
    END IF;
  ELSIF OLD.status = 'VALIDATED' AND NEW.status = 'APPROVED' THEN
    IF OLD.approved_by IS NOT NULL OR NEW.approved_by IS NULL OR NEW.published_at IS NOT NULL
       OR NOT EXISTS (
         SELECT 1 FROM election.approval a
         WHERE a.subject_type = 'RESULTS'
           AND a.subject_id = OLD.id
           AND a.decision = 'APPROVED'
           AND a.approved_by = NEW.approved_by
           AND a.requested_by <> a.approved_by
       ) THEN
      RAISE EXCEPTION 'Result approval requires a recorded independent approval decision'
        USING ERRCODE = 'check_violation';
    END IF;
  ELSIF OLD.status = 'APPROVED' AND NEW.status = 'PUBLISHED' THEN
    IF OLD.approved_by IS NULL OR NEW.approved_by IS DISTINCT FROM OLD.approved_by
       OR OLD.published_at IS NOT NULL OR NEW.published_at IS NULL THEN
      RAISE EXCEPTION 'Only an approved result can be published, with publication time recorded'
        USING ERRCODE = 'check_violation';
    END IF;
  ELSIF OLD.status = 'PUBLISHED' AND NEW.status = 'SUPERSEDED' THEN
    IF NEW.approved_by IS DISTINCT FROM OLD.approved_by
       OR NEW.published_at IS DISTINCT FROM OLD.published_at THEN
      RAISE EXCEPTION 'Superseding a published result cannot rewrite its approval or publication evidence'
        USING ERRCODE = 'check_violation';
    END IF;
  ELSE
    RAISE EXCEPTION 'Invalid result-version status transition: % -> %', OLD.status, NEW.status
      USING ERRCODE = 'check_violation';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER result_version_transition_guard
  BEFORE UPDATE ON audit.result_version
  FOR EACH ROW EXECUTE FUNCTION audit.enforce_result_version_transition();

CREATE TRIGGER result_version_delete_guard
  BEFORE DELETE ON audit.result_version
  FOR EACH ROW EXECUTE FUNCTION audit.enforce_result_version_transition();

CREATE TRIGGER result_version_truncate_guard
  BEFORE TRUNCATE ON audit.result_version
  FOR EACH STATEMENT EXECUTE FUNCTION audit.enforce_result_version_transition();

-- The application may advance workflow metadata only; the trigger above protects
-- immutable totals and requires an independent approval record for APPROVED.
GRANT SELECT, UPDATE ON audit.result_version TO uems_app;
