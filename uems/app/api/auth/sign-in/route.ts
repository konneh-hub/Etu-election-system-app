import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hasValidMutationOrigin } from "@/lib/auth/csrf";
import { writeSecurityAudit } from "@/lib/auth/audit";
import { resolveClientIp } from "@/lib/auth/client-ip";
import { enforceRateLimit, RateLimitError } from "@/lib/auth/rate-limit";
import { hashIdentifier, verifyPassword } from "@/lib/auth/password";
import { createSession, setSessionCookie } from "@/lib/auth/session";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!hasValidMutationOrigin(request)) return NextResponse.json({ error: "Request origin rejected." }, { status: 403 });
  const ip = resolveClientIp(request);
  if (!ip) return NextResponse.json({ error: "Authentication service is not configured securely." }, { status: 503 });

  let body: unknown;
  try {
    if (Number(request.headers.get("content-length") || "0") > 16_384) {
      return NextResponse.json({ error: "Invalid request." }, { status: 413 });
    }
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  if (!body || typeof body !== "object") return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  const input = body as Record<string, unknown>;
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const password = typeof input.password === "string" ? input.password : "";
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password || Buffer.byteLength(password, "utf8") > 1024) {
    return NextResponse.json({ error: "Enter a valid email address and password." }, { status: 400 });
  }

  try {
    await enforceRateLimit(`ip:${ip}`, "AUTH_SIGN_IN_IP", 30, 15 * 60);
    await enforceRateLimit(`account:${email}`, "AUTH_SIGN_IN_ACCOUNT", 10, 15 * 60);
  } catch (error) {
    if (error instanceof RateLimitError) return NextResponse.json({ error: error.message }, { status: 429, headers: { "Retry-After": "900" } });
    return NextResponse.json({ error: "Authentication service is temporarily unavailable." }, { status: 503 });
  }

  const user = await prisma.userAccount.findUnique({
    where: { email },
    select: { id: true, email: true, fullName: true, status: true, deletedAt: true, passwordHash: true },
  });
  const passwordMatches = await verifyPassword(password, user?.passwordHash ?? null);
  const permitted = Boolean(user && user.status === "ACTIVE" && !user.deletedAt && passwordMatches);
  const actor = `auth:${hashIdentifier(email)}:${hashIdentifier(ip)}`;

  if (!permitted || !user) {
    await writeSecurityAudit({ actor, action: "SIGN_IN", outcome: "FAILURE" });
    return NextResponse.json({ error: "Email or password is incorrect, or the account is not available." }, { status: 401 });
  }

  try {
    const session = await createSession(user.id);
    await prisma.userAccount.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
    await writeSecurityAudit({ actor: `user:${user.id}`, action: "SIGN_IN", target: user.id, outcome: "SUCCESS" });
    await setSessionCookie(session.token, session.absoluteExpiresAt);
    return NextResponse.json({ ok: true, redirectTo: "/dashboard" });
  } catch {
    await writeSecurityAudit({ actor, action: "SIGN_IN", outcome: "FAILURE" });
    return NextResponse.json({ error: "Unable to start a secure session. Please try again." }, { status: 503 });
  }
}
