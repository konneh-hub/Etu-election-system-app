import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, AuthorizationError } from "@/lib/auth/authorization";
import { hasValidMutationOrigin } from "@/lib/auth/csrf";
import { writeSecurityAudit } from "@/lib/auth/audit";
import { hashOpaqueToken, newOpaqueToken } from "@/lib/auth/password";
import { sendSecurityLink } from "@/lib/auth/email";
import { enforceRateLimit, RateLimitError } from "@/lib/auth/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!hasValidMutationOrigin(request)) return NextResponse.json({ error: "Request origin rejected." }, { status: 403 });
  let auth;
  try { auth = await requirePermission("account.manage"); }
  catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message.includes("Authentication") ? 401 : 403 });
    return NextResponse.json({ error: "Unable to authorize this action." }, { status: 500 });
  }
  try { await enforceRateLimit(`admin-invite:${auth.userId}`, "ADMIN_INVITATION_RATE", 10, 60 * 60); }
  catch (error) {
    if (error instanceof RateLimitError) return NextResponse.json({ error: error.message }, { status: 429, headers: { "Retry-After": "3600" } });
    return NextResponse.json({ error: "Security controls are temporarily unavailable." }, { status: 503 });
  }

  const { id } = await context.params;
  const user = await prisma.userAccount.findUnique({ where: { id }, select: { id: true, email: true, fullName: true, status: true, deletedAt: true } });
  if (!user || user.status !== "PENDING_ACTIVATION" || user.deletedAt) {
    return NextResponse.json({ error: "Only pending, non-deleted accounts can receive a new invitation." }, { status: 409 });
  }
  const token = newOpaqueToken();
  const tokenHash = hashOpaqueToken(token);
  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  await prisma.userAccount.update({ where: { id }, data: { invitationTokenHash: tokenHash, invitationExpiresAt: expiresAt } });

  if (process.env.NODE_ENV !== "production") {
    const url = new URL("/activate-account", process.env.APP_BASE_URL || new URL(request.url).origin);
    url.searchParams.set("token", token);
    await writeSecurityAudit({ actor: `user:${auth.userId}`, action: "ACCOUNT_INVITATION_RESEND", target: id, outcome: "SUCCESS" });
    return NextResponse.json({ ok: true, invitationUrl: url.toString() });
  }
  try {
    await sendSecurityLink({ to: user.email, fullName: user.fullName, kind: "invitation", token });
  } catch {
    await prisma.userAccount.updateMany({ where: { id, invitationTokenHash: tokenHash }, data: { invitationTokenHash: null, invitationExpiresAt: null } });
    await writeSecurityAudit({ actor: `user:${auth.userId}`, action: "ACCOUNT_INVITATION_RESEND", target: id, outcome: "FAILURE" });
    return NextResponse.json({ error: "Invitation delivery failed. Check SMTP configuration." }, { status: 503 });
  }
  await writeSecurityAudit({ actor: `user:${auth.userId}`, action: "ACCOUNT_INVITATION_RESEND", target: id, outcome: "SUCCESS" });
  return NextResponse.json({ ok: true });
}
