CREATE TABLE "institutional_roster_entries" (
  "id" TEXT NOT NULL,
  "category" "ElectionCategory" NOT NULL,
  "institutional_id" VARCHAR(64) NOT NULL,
  "email" VARCHAR(320) NOT NULL,
  "first_name" VARCHAR(100) NOT NULL,
  "last_name" VARCHAR(100) NOT NULL,
  "other_names" VARCHAR(150),
  "phone_number" VARCHAR(32),
  "faculty_id" TEXT,
  "department_id" TEXT,
  "program" VARCHAR(150),
  "year_of_study" INTEGER,
  "academic_standing" DECIMAL(4,2),
  "institutional_status" VARCHAR(48) NOT NULL,
  "is_active" BOOLEAN NOT NULL DEFAULT true,
  "imported_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "user_id" TEXT,
  "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updated_at" TIMESTAMPTZ(6) NOT NULL,

  CONSTRAINT "institutional_roster_entries_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "institutional_roster_entries_department_requires_faculty_check"
    CHECK ("department_id" IS NULL OR "faculty_id" IS NOT NULL),
  CONSTRAINT "institutional_roster_entries_year_of_study_positive_check"
    CHECK ("year_of_study" IS NULL OR "year_of_study" > 0),
  CONSTRAINT "institutional_roster_entries_academic_standing_nonnegative_check"
    CHECK ("academic_standing" IS NULL OR "academic_standing" >= 0)
);

CREATE UNIQUE INDEX "institutional_roster_entries_email_key"
  ON "institutional_roster_entries"("email");
CREATE UNIQUE INDEX "institutional_roster_entries_user_id_key"
  ON "institutional_roster_entries"("user_id");
CREATE UNIQUE INDEX "institutional_roster_entries_category_institutional_id_key"
  ON "institutional_roster_entries"("category", "institutional_id");
CREATE UNIQUE INDEX "institutional_roster_entries_email_normalized_unique_idx"
  ON "institutional_roster_entries"(lower("email"));
CREATE UNIQUE INDEX "institutional_roster_entries_category_institutional_id_normalized_unique_idx"
  ON "institutional_roster_entries"("category", lower("institutional_id"));
CREATE INDEX "institutional_roster_entries_category_is_active_idx"
  ON "institutional_roster_entries"("category", "is_active");

ALTER TABLE "institutional_roster_entries"
  ADD CONSTRAINT "institutional_roster_entries_faculty_id_fkey"
  FOREIGN KEY ("faculty_id") REFERENCES "faculties"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "institutional_roster_entries"
  ADD CONSTRAINT "institutional_roster_entries_faculty_id_department_id_fkey"
  FOREIGN KEY ("faculty_id", "department_id") REFERENCES "departments"("faculty_id", "id")
  ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "institutional_roster_entries"
  ADD CONSTRAINT "institutional_roster_entries_user_id_fkey"
  FOREIGN KEY ("user_id") REFERENCES "user_accounts"("id")
  ON DELETE SET NULL ON UPDATE CASCADE;
