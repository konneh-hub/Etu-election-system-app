import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hasValidMutationOrigin } from "@/lib/auth/csrf";
import { writeSecurityAudit } from "@/lib/auth/audit";
import { hashOpaqueToken, hashPassword, validOpaqueToken, validatePassword, hashIdentifier } from "@/lib/auth/password";
import { resolveClientIp } from "@/lib/auth/client-ip";
import { enforceRateLimit, RateLimitError } from "@/lib/auth/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!hasValidMutationOrigin(request)) return NextResponse.json({ error: "Request origin rejected." }, { status: 403 });
  const ip = resolveClientIp(request);
  if (!ip) return NextResponse.json({ error: "Authentication service is not configured securely." }, { status: 503 });
  try { await enforceRateLimit(`reset-complete-ip:${ip}`, "AUTH_RESET_COMPLETE_IP", 20, 15 * 60); }
  catch (error) {
    if (error instanceof RateLimitError) return NextResponse.json({ error: error.message }, { status: 429, headers: { "Retry-After": "900" } });
    return NextResponse.json({ error: "Password-reset service is temporarily unavailable." }, { status: 503 });
  }
  let input: Record<string, unknown>;
  try { input = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const token = input.token;
  const password = input.password;
  if (!validOpaqueToken(token) || !validatePassword(password)) {
    return NextResponse.json({ error: "The reset link is invalid or expired, or the password does not meet the requirements." }, { status: 400 });
  }
  const now = new Date();
  const tokenHash = hashOpaqueToken(token);
  const user = await prisma.userAccount.findUnique({
    where: { passwordResetTokenHash: tokenHash },
    select: { id: true, status: true, passwordResetExpiresAt: true, deletedAt: true },
  });
  if (!user || user.status !== "ACTIVE" || user.deletedAt || !user.passwordResetExpiresAt || user.passwordResetExpiresAt <= now) {
    await writeSecurityAudit({ actor: `reset:${hashIdentifier(token)}`, action: "PASSWORD_RESET_COMPLETE", outcome: "FAILURE" });
    return NextResponse.json({ error: "The reset link is invalid or expired." }, { status: 400 });
  }

  const passwordHash = await hashPassword(password);
  const changed = await prisma.$transaction(async (tx) => {
    const update = await tx.userAccount.updateMany({
      where: { id: user.id, status: "ACTIVE", passwordResetTokenHash: tokenHash, passwordResetExpiresAt: { gt: now }, deletedAt: null },
      data: { passwordHash, passwordResetTokenHash: null, passwordResetExpiresAt: null },
    });
    if (update.count !== 1) return false;
    await tx.session.updateMany({ where: { userId: user.id, revokedAt: null }, data: { revokedAt: now } });
    return true;
  });
  if (!changed) return NextResponse.json({ error: "The reset link is invalid or expired." }, { status: 400 });
  await writeSecurityAudit({ actor: `user:${user.id}`, action: "PASSWORD_RESET_COMPLETE", target: user.id, outcome: "SUCCESS" });
  return NextResponse.json({ ok: true, message: "Password updated. Sign in with your new password.", redirectTo: "/sign-in" });
}
