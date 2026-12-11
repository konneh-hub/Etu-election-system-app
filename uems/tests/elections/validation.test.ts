import assert from "node:assert/strict";
import test from "node:test";
import { ElectionInputError, parseElectionDraft } from "../../lib/elections/validation";

const validDraft = () => ({
  title: "ETU-SL Student Union Election",
  description: "Approved university election draft",
  type: "SRC",
  timezone: "Africa/Freetown",
  nominationOpen: "2030-09-01T09:00:00.000Z",
  nominationClose: "2030-09-15T17:00:00.000Z",
  votingOpen: "2030-10-01T09:00:00.000Z",
  votingClose: "2030-10-02T17:00:00.000Z",
  eligibilityScope: { memberTypes: ["STUDENT"], faculties: ["Engineering & Innovation"] },
  contests: [{ position: "President", maxSelections: 1, ballotInstructions: "Choose up to one candidate.", displayOrder: 0 }],
});

test("accepts a valid documented election draft", () => {
  const parsed = parseElectionDraft(validDraft());
  assert.equal(parsed.title, "ETU-SL Student Union Election");
  assert.equal(parsed.type, "SRC");
  assert.equal(parsed.contests.length, 1);
  assert.deepEqual(parsed.eligibilityScope.memberTypes, ["STUDENT"]);
});

test("rejects an unsupported election type", () => {
  assert.throws(() => parseElectionDraft({ ...validDraft(), type: "NATIONAL" }), ElectionInputError);
});

test("rejects an invalid IANA timezone", () => {
  assert.throws(() => parseElectionDraft({ ...validDraft(), timezone: "Not/A_Timezone" }), ElectionInputError);
});

test("rejects a voting window that closes before it opens", () => {
  assert.throws(() => parseElectionDraft({ ...validDraft(), votingClose: "2030-09-30T09:00:00.000Z" }), /Voting must close after it opens/);
});

test("requires nomination opening and closing to be supplied together", () => {
  assert.throws(() => parseElectionDraft({ ...validDraft(), nominationClose: null }), /Provide both nomination opening and closing times/);
});

test("rejects nomination windows that extend beyond voting start", () => {
  assert.throws(() => parseElectionDraft({ ...validDraft(), nominationClose: "2030-10-01T10:00:00.000Z" }), /Nomination must close no later than voting opens/);
});

test("rejects duplicate contest names case-insensitively", () => {
  const draft = validDraft();
  draft.contests.push({ position: "president", maxSelections: 1, ballotInstructions: null, displayOrder: 1 });
  assert.throws(() => parseElectionDraft(draft), /position names must be unique/);
});

test("allows an incomplete scope while saving a draft; submission validates completeness", () => {
  assert.deepEqual(parseElectionDraft({ ...validDraft(), eligibilityScope: {} }).eligibilityScope, {});
  // Empty scope is rejected when a draft is submitted, not while staff are saving it.
});

test("rejects selection limits outside the supported schema range", () => {
  assert.throws(() => parseElectionDraft({ ...validDraft(), contests: [{ position: "President", maxSelections: 0 }] }), /invalid selection limit/);
});

test("rejects unsupported eligibility-scope fields", () => {
  assert.throws(() => parseElectionDraft({ ...validDraft(), eligibilityScope: { studentGpaCutoff: 3.5 } }), /unsupported fields/);
});
