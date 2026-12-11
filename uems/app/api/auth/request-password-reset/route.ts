import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { hasValidMutationOrigin } from "@/lib/auth/csrf";
import { sendSecurityLink } from "@/lib/auth/email";
import { writeSecurityAudit } from "@/lib/auth/audit";
import { resolveClientIp } from "@/lib/auth/client-ip";
import { enforceRateLimit, RateLimitError } from "@/lib/auth/rate-limit";
import { hashIdentifier, hashOpaqueToken, newOpaqueToken } from "@/lib/auth/password";

export const runtime = "nodejs";
const GENERIC = { ok: true, message: "If the account is eligible, password-reset instructions will be sent to its registered email address." };

export async function POST(request: Request) {
  if (!hasValidMutationOrigin(request)) return NextResponse.json({ error: "Request origin rejected." }, { status: 403 });
  const ip = resolveClientIp(request);
  if (!ip) return NextResponse.json({ error: "Authentication service is not configured securely." }, { status: 503 });
  let input: Record<string, unknown>;
  try { input = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return NextResponse.json(GENERIC);

  try {
    await enforceRateLimit(`reset-ip:${ip}`, "AUTH_RESET_IP", 20, 60 * 60);
    await enforceRateLimit(`reset-account:${email}`, "AUTH_RESET_ACCOUNT", 5, 60 * 60);
  } catch (error) {
    if (error instanceof RateLimitError) return NextResponse.json(GENERIC);
    return NextResponse.json(GENERIC);
  }

  const user = await prisma.userAccount.findUnique({
    where: { email },
    select: { id: true, email: true, fullName: true, status: true, deletedAt: true },
  });
  if (!user || user.status !== "ACTIVE" || user.deletedAt) return NextResponse.json(GENERIC);

  const token = newOpaqueToken();
  const tokenHash = hashOpaqueToken(token);
  const expiresAt = new Date(Date.now() + 60 * 60 * 1000);
  await prisma.userAccount.update({
    where: { id: user.id },
    data: { passwordResetTokenHash: tokenHash, passwordResetExpiresAt: expiresAt },
  });
  try {
    await sendSecurityLink({ to: user.email, fullName: user.fullName, kind: "password-reset", token });
    await writeSecurityAudit({ actor: `user:${user.id}`, action: "PASSWORD_RESET_REQUEST", target: user.id, outcome: "SUCCESS" });
  } catch {
    await prisma.userAccount.updateMany({
      where: { id: user.id, passwordResetTokenHash: tokenHash },
      data: { passwordResetTokenHash: null, passwordResetExpiresAt: null },
    });
    await writeSecurityAudit({ actor: `reset:${hashIdentifier(email)}`, action: "PASSWORD_RESET_REQUEST", outcome: "FAILURE" });
  }
  return NextResponse.json(GENERIC);
}
