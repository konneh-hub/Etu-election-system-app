import assert from "node:assert/strict";
import test from "node:test";
import { parseVoterCsv, VoterCsvError } from "../../lib/elections/voter-roll";

test("parses a documented voter-roll CSV with optional eligibility attributes", () => {
  const rows = parseVoterCsv(
    "institutionMemberRef,contestPosition,memberType,faculty,department,year,membershipGroup\r\n" +
    "ETU-001,President,STUDENT,\"Engineering & Innovation\",IT,4,Undergraduate\r\n",
    100,
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].institutionMemberRef, "ETU-001");
  assert.equal(rows[0].contestPosition, "President");
  assert.equal(rows[0].faculty, "Engineering & Innovation");
  assert.equal(rows[0].year, "4");
});

test("supports escaped quotes and commas in quoted CSV fields", () => {
  const rows = parseVoterCsv(
    'institutionMemberRef,contestPosition,faculty\nETU-002,President,"Faculty ""A"", West"\n',
    100,
  );
  assert.equal(rows[0].faculty, 'Faculty "A", West');
});

test("rejects unsupported columns instead of silently ignoring them", () => {
  assert.throws(
    () => parseVoterCsv("institutionMemberRef,contestPosition,password\nETU-001,President,secret\n", 100),
    VoterCsvError,
  );
});

test("rejects duplicate column headers", () => {
  assert.throws(
    () => parseVoterCsv("institutionMemberRef,contestPosition,contestPosition\nETU-001,President,President\n", 100),
    /duplicate column headers/,
  );
});

test("rejects malformed quoted fields", () => {
  assert.throws(
    () => parseVoterCsv('institutionMemberRef,contestPosition\nETU-001,"President\n', 100),
    /unterminated quoted field/,
  );
});

test("rejects rows with missing required values", () => {
  assert.throws(
    () => parseVoterCsv("institutionMemberRef,contestPosition\n,President\n", 100),
    /missing or invalid institutionMemberRef/,
  );
});

test("enforces the configured row limit", () => {
  assert.throws(
    () => parseVoterCsv("institutionMemberRef,contestPosition\nETU-001,President\nETU-002,President\n", 1),
    /row limit/,
  );
});
