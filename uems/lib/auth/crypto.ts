import "server-only";
import { createHmac, randomBytes } from "node:crypto";
import bcrypt from "bcryptjs";

const BCRYPT_COST = 12;

function authSecret() {
  const secret = process.env.AUTH_SECRET;

  if (!secret || secret.length < 32 || secret.startsWith("replace-")) {
    throw new Error("AUTH_SECRET must be replaced with at least 32 random characters.");
  }

  return secret;
}

export function normalizeEmail(value: string) {
  return value.trim().toLowerCase();
}

export function normalizeInstitutionalId(value: string) {
  return value.trim().toUpperCase();
}

export function normalizeLoginIdentifier(value: string) {
  return value.trim().toLowerCase();
}

export function createOpaqueToken() {
  return randomBytes(32).toString("base64url");
}

export function digestToken(value: string) {
  return createHmac("sha256", authSecret()).update(value).digest("hex");
}

export async function hashPassword(password: string) {
  return bcrypt.hash(password, BCRYPT_COST);
}

export async function verifyPassword(password: string, passwordHash: string) {
  if (Buffer.byteLength(password, "utf8") > 72) {
    return false;
  }
  return bcrypt.compare(password, passwordHash);
}

export function isValidPassword(password: string) {
  return (
    password.length >= 8 &&
    Buffer.byteLength(password, "utf8") <= 72 &&
    /[a-z]/.test(password) &&
    /[A-Z]/.test(password) &&
    /\d/.test(password) &&
    /[^a-zA-Z0-9]/.test(password)
  );
}
