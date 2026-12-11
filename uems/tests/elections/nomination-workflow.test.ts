import assert from "node:assert/strict";
import test from "node:test";
import { isAllowedNominationTransition } from "../../lib/elections/nomination-workflow";

test("applicants can submit drafts and resubmit after requested corrections", () => {
  assert.equal(isAllowedNominationTransition("APPLICANT", "DRAFT", "SUBMITTED"), true);
  assert.equal(isAllowedNominationTransition("APPLICANT", "NEEDS_CORRECTION", "SUBMITTED"), true);
});

test("applicants cannot approve or reject their own nomination", () => {
  assert.equal(isAllowedNominationTransition("APPLICANT", "UNDER_REVIEW", "APPROVED"), false);
  assert.equal(isAllowedNominationTransition("APPLICANT", "DRAFT", "APPROVED"), false);
});

test("reviewers must start review before making a decision", () => {
  assert.equal(isAllowedNominationTransition("REVIEWER", "SUBMITTED", "UNDER_REVIEW"), true);
  assert.equal(isAllowedNominationTransition("REVIEWER", "SUBMITTED", "APPROVED"), false);
});

test("reviewers can decide only nominations already under review", () => {
  assert.equal(isAllowedNominationTransition("REVIEWER", "UNDER_REVIEW", "APPROVED"), true);
  assert.equal(isAllowedNominationTransition("REVIEWER", "UNDER_REVIEW", "REJECTED"), true);
  assert.equal(isAllowedNominationTransition("REVIEWER", "UNDER_REVIEW", "NEEDS_CORRECTION"), true);
});

test("final decisions cannot be changed through the ordinary review workflow", () => {
  for (const status of ["APPROVED", "REJECTED", "WITHDRAWN"] as const) {
    assert.equal(isAllowedNominationTransition("REVIEWER", status, "UNDER_REVIEW"), false);
    assert.equal(isAllowedNominationTransition("APPLICANT", status, "SUBMITTED"), false);
  }
});
