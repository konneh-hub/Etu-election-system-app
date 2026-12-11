import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hasValidMutationOrigin } from "@/lib/auth/csrf";
import { writeSecurityAudit } from "@/lib/auth/audit";
import { hashOpaqueToken, hashPassword, validOpaqueToken, validatePassword, hashIdentifier, newOpaqueToken } from "@/lib/auth/password";
import { ABSOLUTE_SESSION_MS, IDLE_SESSION_MS, setSessionCookie } from "@/lib/auth/session";
import { resolveClientIp } from "@/lib/auth/client-ip";
import { enforceRateLimit, RateLimitError } from "@/lib/auth/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!hasValidMutationOrigin(request)) return NextResponse.json({ error: "Request origin rejected." }, { status: 403 });
  const ip = resolveClientIp(request);
  if (!ip) return NextResponse.json({ error: "Authentication service is not configured securely." }, { status: 503 });
  try { await enforceRateLimit(`activation-ip:${ip}`, "AUTH_ACTIVATION_IP", 15, 15 * 60); }
  catch (error) {
    if (error instanceof RateLimitError) return NextResponse.json({ error: error.message }, { status: 429, headers: { "Retry-After": "900" } });
    return NextResponse.json({ error: "Activation service is temporarily unavailable." }, { status: 503 });
  }
  let input: Record<string, unknown>;
  try { input = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const token = input.token;
  const password = input.password;
  if (!validOpaqueToken(token) || !validatePassword(password)) {
    return NextResponse.json({ error: "The invitation is invalid or expired, or the password does not meet the requirements." }, { status: 400 });
  }

  const now = new Date();
  const tokenHash = hashOpaqueToken(token);
  const user = await prisma.userAccount.findUnique({
    where: { invitationTokenHash: tokenHash },
    select: { id: true, email: true, fullName: true, status: true, invitationExpiresAt: true },
  });
  if (!user || user.status !== "PENDING_ACTIVATION" || !user.invitationExpiresAt || user.invitationExpiresAt <= now) {
    await writeSecurityAudit({ actor: `invite:${hashIdentifier(token)}`, action: "INVITATION_ACCEPT", outcome: "FAILURE" });
    return NextResponse.json({ error: "The invitation is invalid or expired." }, { status: 400 });
  }

  const passwordHash = await hashPassword(password);
  const sessionToken = newOpaqueToken();
  const sessionTokenHash = hashOpaqueToken(sessionToken);
  const absoluteExpiresAt = new Date(now.getTime() + ABSOLUTE_SESSION_MS);
  const expiresAt = new Date(Math.min(now.getTime() + IDLE_SESSION_MS, absoluteExpiresAt.getTime()));

  const result = await prisma.$transaction(async (tx) => {
    const updated = await tx.userAccount.updateMany({
      where: {
        id: user.id,
        status: "PENDING_ACTIVATION",
        invitationTokenHash: tokenHash,
        invitationExpiresAt: { gt: now },
        deletedAt: null,
      },
      data: {
        passwordHash,
        status: "ACTIVE",
        invitationTokenHash: null,
        invitationExpiresAt: null,
      },
    });
    if (updated.count !== 1) return false;
    await tx.session.create({
      data: {
        userId: user.id,
        tokenHash: sessionTokenHash,
        createdAt: now,
        lastActivityAt: now,
        expiresAt,
        absoluteExpiresAt,
      },
    });
    return true;
  });

  if (!result) return NextResponse.json({ error: "The invitation is invalid or expired." }, { status: 400 });
  await writeSecurityAudit({ actor: `user:${user.id}`, action: "ACCOUNT_ACTIVATE", target: user.id, outcome: "SUCCESS" });
  await setSessionCookie(sessionToken, absoluteExpiresAt);
  return NextResponse.json({ ok: true, redirectTo: "/dashboard" });
}
