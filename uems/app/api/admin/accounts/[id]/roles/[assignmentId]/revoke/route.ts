import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, AuthorizationError } from "@/lib/auth/authorization";
import { hasValidMutationOrigin } from "@/lib/auth/csrf";
import { writeSecurityAudit } from "@/lib/auth/audit";
import { enforceRateLimit, RateLimitError } from "@/lib/auth/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string; assignmentId: string }> }) {
  if (!hasValidMutationOrigin(request)) return NextResponse.json({ error: "Request origin rejected." }, { status: 403 });
  let auth;
  try { auth = await requirePermission("role.manage"); }
  catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message.includes("Authentication") ? 401 : 403 });
    return NextResponse.json({ error: "Unable to authorize this action." }, { status: 500 });
  }
  try { await enforceRateLimit(`role-revoke:${auth.userId}`, "ADMIN_ROLE_REVOKE", 60, 60 * 60); }
  catch (error) {
    if (error instanceof RateLimitError) return NextResponse.json({ error: error.message }, { status: 429, headers: { "Retry-After": "3600" } });
    return NextResponse.json({ error: "Role-management security controls are temporarily unavailable." }, { status: 503 });
  }
  const { id: targetUserId, assignmentId } = await context.params;
  if (targetUserId === auth.userId) return NextResponse.json({ error: "You cannot change your own role assignments." }, { status: 403 });
  let input: Record<string, unknown>;
  try { input = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const reason = typeof input.reason === "string" ? input.reason.trim() : "";
  if (reason.length < 5 || reason.length > 180) return NextResponse.json({ error: "Provide a reason between 5 and 180 characters." }, { status: 400 });

  const assignment = await prisma.userRole.findFirst({
    where: { id: assignmentId, userId: targetUserId, revokedAt: null },
    include: { roleIdRelation: { select: { code: true } } },
  });
  if (!assignment) return NextResponse.json({ error: "Active role assignment not found." }, { status: 404 });
  if (assignment.roleIdRelation.code === "SYSTEM_ADMIN") {
    const others = await prisma.userRole.count({
      where: {
        userId: { not: targetUserId },
        roleIdRelation: { code: "SYSTEM_ADMIN" },
        scopeType: "GLOBAL",
        revokedAt: null,
        validFrom: { lte: new Date() },
        OR: [{ validUntil: null }, { validUntil: { gt: new Date() } }],
        userIdRelation: { status: "ACTIVE", deletedAt: null },
      },
    });
    if (others === 0) return NextResponse.json({ error: "The last active system administrator role cannot be revoked." }, { status: 409 });
  }
  const now = new Date();
  const updated = await prisma.userRole.updateMany({
    where: { id: assignment.id, userId: targetUserId, revokedAt: null },
    data: { revokedAt: now, revokedBy: auth.userId },
  });
  if (updated.count !== 1) return NextResponse.json({ error: "Role assignment changed concurrently. Refresh and try again." }, { status: 409 });
  await writeSecurityAudit({ actor: `user:${auth.userId}`, action: "ROLE_REVOKE", target: targetUserId, outcome: "SUCCESS", correlationRef: `${assignment.roleIdRelation.code}: ${reason}` });
  return NextResponse.json({ ok: true, message: "Role assignment revoked." });
}
