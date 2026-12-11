import assert from "node:assert/strict";
import test from "node:test";
import { IncidentInputError, parseIncidentInput } from "../../lib/incidents/validation";

const valid = () => ({ category: "INCIDENT", description: "A suspected election integrity issue requires review.", evidenceRef: "ticket:UEMS-123" });

test("accepts an authenticated incident payload shape", () => {
  const parsed = parseIncidentInput(valid());
  assert.equal(parsed.category, "INCIDENT");
  assert.equal(parsed.electionId, null);
  assert.equal(parsed.evidenceRef, "ticket:UEMS-123");
});

test("rejects unsupported incident categories", () => {
  assert.throws(() => parseIncidentInput({ ...valid(), category: "OTHER" }), IncidentInputError);
});

test("rejects descriptions that are too short or too long", () => {
  assert.throws(() => parseIncidentInput({ ...valid(), description: "short" }), IncidentInputError);
  assert.throws(() => parseIncidentInput({ ...valid(), description: "x".repeat(10001) }), IncidentInputError);
});

test("validates optional election IDs and evidence reference lengths", () => {
  assert.throws(() => parseIncidentInput({ ...valid(), electionId: "not-a-uuid" }), IncidentInputError);
  assert.throws(() => parseIncidentInput({ ...valid(), evidenceRef: "x".repeat(2001) }), IncidentInputError);
  assert.equal(parseIncidentInput({ ...valid(), electionId: "f47ac10b-58cc-4372-a567-0e02b2c3d479" }).electionId, "f47ac10b-58cc-4372-a567-0e02b2c3d479");
});
