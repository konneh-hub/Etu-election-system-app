import test from "node:test";
import assert from "node:assert/strict";
import { hashPassword, hashOpaqueToken, newOpaqueToken, validOpaqueToken, validatePassword, verifyPassword } from "../../lib/auth/password";

test("password policy requires at least 12 characters and rejects non-strings", () => {
  assert.equal(validatePassword("short"), false);
  assert.equal(validatePassword("long-enough-password"), true);
  assert.equal(validatePassword(12345), false);
});

test("password hashes are salted and verify only the matching password", async () => {
  const first = await hashPassword("correct horse battery staple");
  const second = await hashPassword("correct horse battery staple");
  assert.notEqual(first, second);
  assert.equal(await verifyPassword("correct horse battery staple", first), true);
  assert.equal(await verifyPassword("incorrect password", first), false);
  assert.equal(await verifyPassword("correct horse battery staple", null), false);
});

test("opaque tokens are high entropy and stored as one-way hashes", () => {
  const token = newOpaqueToken();
  assert.equal(validOpaqueToken(token), true);
  assert.notEqual(hashOpaqueToken(token).toString("hex"), token);
  assert.notEqual(hashOpaqueToken(token).toString("hex"), hashOpaqueToken(newOpaqueToken()).toString("hex"));
  assert.equal(validOpaqueToken("not-a-token"), false);
});
