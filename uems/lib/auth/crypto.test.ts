import assert from "node:assert/strict";
import test from "node:test";
import {
  digestToken,
  hashPassword,
  isValidPassword,
  normalizeEmail,
  normalizeInstitutionalId,
  normalizeLoginIdentifier,
  verifyPassword,
} from "./crypto";

test("account identifiers are normalized consistently", () => {
  assert.equal(normalizeEmail("  Voter@Example.edu.sl "), "voter@example.edu.sl");
  assert.equal(normalizeInstitutionalId(" etu-2026 "), "ETU-2026");
  assert.equal(normalizeLoginIdentifier(" Student.Name "), "student.name");
});

test("password policy requires length and all four character classes", () => {
  assert.equal(isValidPassword("Election!2026"), true);
  assert.equal(isValidPassword("A".repeat(68) + "a1!?"), true);
  assert.equal(isValidPassword("A".repeat(68) + "a1!?" + "x"), false);
  assert.equal(isValidPassword("election!2026"), false);
  assert.equal(isValidPassword("Election2026"), false);
  assert.equal(isValidPassword("E!6a"), false);
  assert.equal(isValidPassword("A".repeat(129) + "a1!"), false);
});

test("passwords use adaptive hashes and token digests are stable", async () => {
  process.env.AUTH_SECRET = "test-only-auth-secret-with-at-least-32-characters";
  const hash = await hashPassword("Election!2026");
  assert.notEqual(hash, "Election!2026");
  assert.equal(await verifyPassword("Election!2026", hash), true);
  assert.equal(await verifyPassword("Election!2027", hash), false);
  const maximumLengthPassword = "A".repeat(68) + "a1!?";
  const maximumLengthHash = await hashPassword(maximumLengthPassword);
  assert.equal(await verifyPassword(maximumLengthPassword + "extra", maximumLengthHash), false);
  assert.equal(digestToken("one-time-token"), digestToken("one-time-token"));
  assert.notEqual(digestToken("one-time-token"), digestToken("different-token"));
});
