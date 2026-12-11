import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, AuthorizationError } from "@/lib/auth/authorization";
import { hasValidMutationOrigin } from "@/lib/auth/csrf";
import { writeSecurityAudit } from "@/lib/auth/audit";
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
  try { await enforceRateLimit(`account-status:${auth.userId}`, "ADMIN_ACCOUNT_STATUS", 60, 60 * 60); }
  catch (error) {
    if (error instanceof RateLimitError) return NextResponse.json({ error: error.message }, { status: 429, headers: { "Retry-After": "3600" } });
    return NextResponse.json({ error: "Account security controls are temporarily unavailable." }, { status: 503 });
  }
  const { id } = await context.params;
  if (id === auth.userId) return NextResponse.json({ error: "You cannot suspend or deactivate your own account through this action." }, { status: 403 });
  let input: Record<string, unknown>;
  try { input = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const status = input.status;
  const reason = typeof input.reason === "string" ? input.reason.trim() : "";
  if (!["ACTIVE", "SUSPENDED", "INACTIVE"].includes(String(status)) || reason.length < 5 || reason.length > 180) {
    return NextResponse.json({ error: "Choose a valid account status and provide a reason." }, { status: 400 });
  }
  const target = await prisma.userAccount.findUnique({
    where: { id },
    select: { id: true, status: true, passwordHash: true, deletedAt: true },
  });
  if (!target || target.deletedAt) return NextResponse.json({ error: "Account not found." }, { status: 404 });
  if (target.status === "PENDING_ACTIVATION") return NextResponse.json({ error: "Pending accounts must be activated by invitation. Use the invitation resend action instead." }, { status: 409 });
  if (status === "ACTIVE" && !target.passwordHash) return NextResponse.json({ error: "This account has not completed activation. Issue a new invitation instead." }, { status: 409 });
  if (target.status === status) return NextResponse.json({ ok: true, message: "The account already has this status." });

  const isSystemAdmin = await prisma.userRole.findFirst({
    where: { userId: id, roleIdRelation: { code: "SYSTEM_ADMIN" }, scopeType: "GLOBAL", revokedAt: null },
    select: { id: true },
  });
  if (isSystemAdmin && status !== "ACTIVE") {
    const otherAdmins = await prisma.userRole.count({
      where: {
        userId: { not: id },
        roleIdRelation: { code: "SYSTEM_ADMIN" },
        scopeType: "GLOBAL",
        revokedAt: null,
        validFrom: { lte: new Date() },
        OR: [{ validUntil: null }, { validUntil: { gt: new Date() } }],
        userIdRelation: { status: "ACTIVE", deletedAt: null },
      },
    });
    if (otherAdmins === 0) return NextResponse.json({ error: "The last active system administrator cannot be suspended or deactivated." }, { status: 409 });
  }

  const now = new Date();
  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.userAccount.updateMany({ where: { id, status: target.status, deletedAt: null }, data: { status: status as "ACTIVE" | "SUSPENDED" | "INACTIVE" } });
    if (result.count !== 1) return false;
    if (status !== "ACTIVE") await tx.session.updateMany({ where: { userId: id, revokedAt: null }, data: { revokedAt: now } });
    return true;
  });
  if (!updated) return NextResponse.json({ error: "Account status changed concurrently. Refresh and try again." }, { status: 409 });
  await writeSecurityAudit({ actor: `user:${auth.userId}`, action: "ACCOUNT_STATUS_CHANGE", target: id, outcome: "SUCCESS", correlationRef: `${status}: ${reason}` });
  return NextResponse.json({ ok: true, status });
}
