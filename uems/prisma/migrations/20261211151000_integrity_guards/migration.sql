-- Keep important election invariants in PostgreSQL as a second line of defense.
ALTER TABLE "user_accounts"
  ADD CONSTRAINT "user_accounts_failed_login_count_nonnegative_check"
  CHECK ("failed_login_count" >= 0),
  ADD CONSTRAINT "user_accounts_active_requires_approval_and_verification_check"
  CHECK ("status" <> 'ACTIVE' OR ("approved_at" IS NOT NULL AND "email_verified_at" IS NOT NULL));

CREATE UNIQUE INDEX "user_accounts_email_normalized_unique_idx"
  ON "user_accounts" (lower("email"));
CREATE UNIQUE INDEX "user_accounts_username_normalized_unique_idx"
  ON "user_accounts" (lower("username"))
  WHERE "username" IS NOT NULL;

ALTER TABLE "student_profiles"
  ADD CONSTRAINT "student_profiles_year_of_study_positive_check"
  CHECK ("year_of_study" IS NULL OR "year_of_study" > 0),
  ADD CONSTRAINT "student_profiles_academic_standing_nonnegative_check"
  CHECK ("academic_standing" IS NULL OR "academic_standing" >= 0);

ALTER TABLE "user_roles"
  ADD CONSTRAINT "user_roles_department_requires_faculty_check"
  CHECK ("department_id" IS NULL OR "faculty_id" IS NOT NULL);

CREATE UNIQUE INDEX "user_roles_active_scope_unique_idx"
  ON "user_roles" (
    "user_id",
    "role_id",
    COALESCE("election_id", ''),
    COALESCE("faculty_id", ''),
    COALESCE("department_id", '')
  )
  WHERE "revoked_at" IS NULL;

ALTER TABLE "elections"
  ADD CONSTRAINT "elections_payment_configuration_check"
  CHECK (
    NOT "payment_required"
    OR ("payment_amount" IS NOT NULL AND "payment_amount" >= 0 AND "payment_currency" IS NOT NULL)
  ),
  ADD CONSTRAINT "elections_payment_currency_format_check"
  CHECK ("payment_currency" IS NULL OR "payment_currency" ~ '^[A-Z]{3}$'),
  ADD CONSTRAINT "elections_nomination_window_check"
  CHECK ("nomination_opens_at" IS NULL OR "nomination_closes_at" IS NULL OR "nomination_opens_at" < "nomination_closes_at"),
  ADD CONSTRAINT "elections_campaign_window_check"
  CHECK ("campaign_opens_at" IS NULL OR "campaign_closes_at" IS NULL OR "campaign_opens_at" < "campaign_closes_at"),
  ADD CONSTRAINT "elections_voting_window_check"
  CHECK ("voting_opens_at" IS NULL OR "voting_closes_at" IS NULL OR "voting_opens_at" < "voting_closes_at"),
  ADD CONSTRAINT "elections_silent_period_check"
  CHECK ("silent_period_starts_at" IS NULL OR "voting_opens_at" IS NULL OR "silent_period_starts_at" <= "voting_opens_at"),
  ADD CONSTRAINT "elections_complaints_deadline_check"
  CHECK ("complaints_close_at" IS NULL OR "voting_closes_at" IS NULL OR "complaints_close_at" >= "voting_closes_at");

ALTER TABLE "election_positions"
  ADD CONSTRAINT "election_positions_selection_limit_positive_check"
  CHECK ("selection_limit" > 0);

ALTER TABLE "election_stages"
  ADD CONSTRAINT "election_stages_sequence_positive_check"
  CHECK ("sequence" > 0),
  ADD CONSTRAINT "election_stages_time_window_check"
  CHECK ("opens_at" IS NULL OR "closes_at" IS NULL OR "opens_at" < "closes_at");

ALTER TABLE "voter_list_snapshots"
  ADD CONSTRAINT "voter_list_snapshots_version_positive_check"
  CHECK ("version" > 0),
  ADD CONSTRAINT "voter_list_snapshots_freeze_timestamp_check"
  CHECK ("is_frozen" = ("frozen_at" IS NOT NULL));

ALTER TABLE "payment_transactions"
  ADD CONSTRAINT "payment_transactions_amount_positive_check"
  CHECK ("amount" > 0),
  ADD CONSTRAINT "payment_transactions_currency_format_check"
  CHECK ("currency" ~ '^[A-Z]{3}$'),
  ADD CONSTRAINT "payment_transactions_verified_timestamp_check"
  CHECK ("status" <> 'VERIFIED' OR "verified_at" IS NOT NULL);

ALTER TABLE "voting_credentials"
  ADD CONSTRAINT "voting_credentials_attempt_limits_check"
  CHECK ("max_attempts" > 0 AND "attempt_count" >= 0 AND "attempt_count" <= "max_attempts");

CREATE UNIQUE INDEX "voting_credentials_one_unconsumed_per_entitlement_idx"
  ON "voting_credentials" ("entitlement_id")
  WHERE "consumed_at" IS NULL AND "revoked_at" IS NULL;
CREATE UNIQUE INDEX "voting_sessions_one_active_per_entitlement_idx"
  ON "voting_sessions" ("entitlement_id")
  WHERE "status" = 'ACTIVE';

ALTER TABLE "ballot_selections"
  ADD CONSTRAINT "ballot_selections_candidate_or_abstention_check"
  CHECK (
    ("is_abstention" AND "nomination_id" IS NULL)
    OR (NOT "is_abstention" AND "nomination_id" IS NOT NULL)
  );

ALTER TABLE "result_tallies"
  ADD CONSTRAINT "result_tallies_counts_nonnegative_check"
  CHECK (
    "valid_vote_count" >= 0
    AND "abstention_count" >= 0
    AND "turnout_count" >= 0
    AND "turnout_denominator" >= 0
  ),
  ADD CONSTRAINT "result_tallies_percentage_range_check"
  CHECK ("percentage" IS NULL OR ("percentage" >= 0 AND "percentage" <= 100));

ALTER TABLE "roster_import_rows"
  ADD CONSTRAINT "roster_import_rows_row_number_positive_check"
  CHECK ("row_number" > 0);

CREATE FUNCTION "uems_reject_immutable_change"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Rows in % are immutable', TG_TABLE_NAME
    USING ERRCODE = '55000';
END;
$$;

CREATE TRIGGER "audit_events_append_only"
  BEFORE UPDATE OR DELETE ON "audit_events"
  FOR EACH ROW EXECUTE FUNCTION "uems_reject_immutable_change"();
CREATE TRIGGER "ballots_append_only"
  BEFORE UPDATE OR DELETE ON "ballots"
  FOR EACH ROW EXECUTE FUNCTION "uems_reject_immutable_change"();
CREATE TRIGGER "ballot_selections_append_only"
  BEFORE UPDATE OR DELETE ON "ballot_selections"
  FOR EACH ROW EXECUTE FUNCTION "uems_reject_immutable_change"();
CREATE TRIGGER "voter_participation_append_only"
  BEFORE UPDATE OR DELETE ON "voter_participation"
  FOR EACH ROW EXECUTE FUNCTION "uems_reject_immutable_change"();
CREATE TRIGGER "vote_receipts_append_only"
  BEFORE UPDATE OR DELETE ON "vote_receipts"
  FOR EACH ROW EXECUTE FUNCTION "uems_reject_immutable_change"();
CREATE TRIGGER "election_stage_transitions_append_only"
  BEFORE UPDATE OR DELETE ON "election_stage_transitions"
  FOR EACH ROW EXECUTE FUNCTION "uems_reject_immutable_change"();

CREATE FUNCTION "uems_guard_frozen_voter_snapshots"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  target_snapshot_id TEXT;
  snapshot_is_frozen BOOLEAN;
BEGIN
  IF TG_TABLE_NAME = 'voter_list_snapshots' THEN
    IF TG_OP = 'DELETE' AND OLD."is_frozen" THEN
      RAISE EXCEPTION 'A frozen voter-list snapshot cannot be deleted' USING ERRCODE = '55000';
    END IF;
    IF TG_OP = 'UPDATE' AND OLD."is_frozen" THEN
      RAISE EXCEPTION 'A frozen voter-list snapshot cannot be changed' USING ERRCODE = '55000';
    END IF;
    IF TG_OP = 'DELETE' THEN
      RETURN OLD;
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' AND OLD."snapshot_id" IS DISTINCT FROM NEW."snapshot_id" THEN
    PERFORM "id"
      FROM "voter_list_snapshots"
      WHERE "id" IN (OLD."snapshot_id", NEW."snapshot_id")
      ORDER BY "id"
      FOR UPDATE;

    IF EXISTS (
      SELECT 1
        FROM "voter_list_snapshots"
        WHERE "id" IN (OLD."snapshot_id", NEW."snapshot_id")
          AND "is_frozen"
    ) THEN
      RAISE EXCEPTION 'Entries in a frozen voter-list snapshot cannot be changed' USING ERRCODE = '55000';
    END IF;

    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    target_snapshot_id := OLD."snapshot_id";
  ELSE
    target_snapshot_id := NEW."snapshot_id";
  END IF;

  SELECT "is_frozen"
    INTO snapshot_is_frozen
    FROM "voter_list_snapshots"
    WHERE "id" = target_snapshot_id
    FOR UPDATE;

  IF snapshot_is_frozen THEN
    RAISE EXCEPTION 'Entries in a frozen voter-list snapshot cannot be changed' USING ERRCODE = '55000';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "voter_list_snapshots_freeze_guard"
  BEFORE UPDATE OR DELETE ON "voter_list_snapshots"
  FOR EACH ROW EXECUTE FUNCTION "uems_guard_frozen_voter_snapshots"();
CREATE TRIGGER "voter_list_snapshot_entries_freeze_guard"
  BEFORE INSERT OR UPDATE OR DELETE ON "voter_list_snapshot_entries"
  FOR EACH ROW EXECUTE FUNCTION "uems_guard_frozen_voter_snapshots"();

CREATE FUNCTION "uems_guard_frozen_election_data"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  target_election_id TEXT;
  frozen_at TIMESTAMPTZ;
  voting_opens_at TIMESTAMPTZ;
BEGIN
  IF TG_OP = 'DELETE' THEN
    target_election_id := OLD."election_id";
  ELSE
    target_election_id := NEW."election_id";
  END IF;

  IF TG_OP = 'UPDATE' AND OLD."election_id" IS DISTINCT FROM NEW."election_id" THEN
    RAISE EXCEPTION 'Election-scoped records cannot be moved between elections' USING ERRCODE = '55000';
  END IF;

  SELECT "configuration_frozen_at", "voting_opens_at"
    INTO frozen_at, voting_opens_at
    FROM "elections"
    WHERE "id" = target_election_id
    FOR UPDATE;

  IF frozen_at IS NOT NULL OR (voting_opens_at IS NOT NULL AND voting_opens_at <= CURRENT_TIMESTAMP) THEN
    RAISE EXCEPTION 'Election integrity data is frozen after voting opens' USING ERRCODE = '55000';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER "election_positions_freeze_guard"
  BEFORE INSERT OR UPDATE OR DELETE ON "election_positions"
  FOR EACH ROW EXECUTE FUNCTION "uems_guard_frozen_election_data"();
CREATE TRIGGER "election_stages_freeze_guard"
  BEFORE INSERT OR UPDATE OR DELETE ON "election_stages"
  FOR EACH ROW EXECUTE FUNCTION "uems_guard_frozen_election_data"();
CREATE TRIGGER "election_voter_eligibility_freeze_guard"
  BEFORE INSERT OR UPDATE OR DELETE ON "election_voter_eligibility"
  FOR EACH ROW EXECUTE FUNCTION "uems_guard_frozen_election_data"();
CREATE TRIGGER "candidates_freeze_guard"
  BEFORE INSERT OR UPDATE OR DELETE ON "candidates"
  FOR EACH ROW EXECUTE FUNCTION "uems_guard_frozen_election_data"();
CREATE TRIGGER "candidate_nominations_freeze_guard"
  BEFORE INSERT OR UPDATE OR DELETE ON "candidate_nominations"
  FOR EACH ROW EXECUTE FUNCTION "uems_guard_frozen_election_data"();

CREATE FUNCTION "uems_guard_frozen_election_configuration"() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  IF OLD."configuration_frozen_at" IS NOT NULL
    OR (OLD."voting_opens_at" IS NOT NULL AND OLD."voting_opens_at" <= CURRENT_TIMESTAMP)
  THEN
    IF ROW(
      NEW."name",
      NEW."description",
      NEW."category",
      NEW."academic_year",
      NEW."term",
      NEW."timezone",
      NEW."allow_multiple_positions_per_candidate",
      NEW."payment_required",
      NEW."payment_amount",
      NEW."payment_currency",
      NEW."payment_provider",
      NEW."nomination_opens_at",
      NEW."nomination_closes_at",
      NEW."campaign_opens_at",
      NEW."campaign_closes_at",
      NEW."silent_period_starts_at",
      NEW."voting_opens_at",
      NEW."voting_closes_at",
      NEW."complaints_close_at",
      NEW."voting_rules",
      NEW."result_rules"
    ) IS DISTINCT FROM ROW(
      OLD."name",
      OLD."description",
      OLD."category",
      OLD."academic_year",
      OLD."term",
      OLD."timezone",
      OLD."allow_multiple_positions_per_candidate",
      OLD."payment_required",
      OLD."payment_amount",
      OLD."payment_currency",
      OLD."payment_provider",
      OLD."nomination_opens_at",
      OLD."nomination_closes_at",
      OLD."campaign_opens_at",
      OLD."campaign_closes_at",
      OLD."silent_period_starts_at",
      OLD."voting_opens_at",
      OLD."voting_closes_at",
      OLD."complaints_close_at",
      OLD."voting_rules",
      OLD."result_rules"
    ) THEN
      RAISE EXCEPTION 'Election configuration is immutable after voting opens' USING ERRCODE = '55000';
    END IF;
  END IF;

  IF OLD."configuration_frozen_at" IS NOT NULL
    AND NEW."configuration_frozen_at" IS DISTINCT FROM OLD."configuration_frozen_at"
  THEN
    RAISE EXCEPTION 'An election freeze timestamp cannot be cleared or changed' USING ERRCODE = '55000';
  END IF;

  IF OLD."allow_multiple_positions_per_candidate"
    AND NOT NEW."allow_multiple_positions_per_candidate"
    AND EXISTS (
      SELECT 1
      FROM "candidate_nominations"
      WHERE "election_id" = NEW."id"
      GROUP BY "candidate_id"
      HAVING count(*) > 1
    )
  THEN
    RAISE EXCEPTION 'Resolve multiple-position nominations before disabling the election exception' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "elections_configuration_freeze_guard"
  BEFORE UPDATE ON "elections"
  FOR EACH ROW EXECUTE FUNCTION "uems_guard_frozen_election_configuration"();

CREATE FUNCTION "uems_check_nomination_contest_limit"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  allow_multiple BOOLEAN;
BEGIN
  SELECT "allow_multiple_positions_per_candidate"
    INTO allow_multiple
    FROM "elections"
    WHERE "id" = NEW."election_id"
    FOR UPDATE;

  IF NOT allow_multiple AND EXISTS (
    SELECT 1
      FROM "candidate_nominations"
      WHERE "candidate_id" = NEW."candidate_id"
        AND "election_id" = NEW."election_id"
        AND "id" <> NEW."id"
  ) THEN
    RAISE EXCEPTION 'A candidate may contest only one position in this election' USING ERRCODE = '23505';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "candidate_nominations_contest_limit"
  BEFORE INSERT OR UPDATE OF "candidate_id", "election_id", "position_id" ON "candidate_nominations"
  FOR EACH ROW EXECUTE FUNCTION "uems_check_nomination_contest_limit"();

CREATE FUNCTION "uems_check_voting_entitlement_payment"() RETURNS trigger
LANGUAGE plpgsql AS $$
DECLARE
  payment_required BOOLEAN;
  payment_status "PaymentStatus";
BEGIN
  SELECT "payment_required"
    INTO payment_required
    FROM "elections"
    WHERE "id" = NEW."election_id";

  IF NEW."payment_transaction_id" IS NULL THEN
    IF payment_required THEN
      RAISE EXCEPTION 'A verified payment is required before granting this voting entitlement' USING ERRCODE = '23514';
    END IF;
    RETURN NEW;
  END IF;

  SELECT "status"
    INTO payment_status
    FROM "payment_transactions"
    WHERE "id" = NEW."payment_transaction_id"
      AND "election_id" = NEW."election_id"
      AND "user_id" = NEW."user_id";

  IF payment_status IS DISTINCT FROM 'VERIFIED'::"PaymentStatus" THEN
    RAISE EXCEPTION 'Voting entitlements require a verified payment for the same account and election' USING ERRCODE = '23514';
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER "voting_entitlements_payment_guard"
  BEFORE INSERT OR UPDATE OF "election_id", "user_id", "payment_transaction_id" ON "voting_entitlements"
  FOR EACH ROW EXECUTE FUNCTION "uems_check_voting_entitlement_payment"();
