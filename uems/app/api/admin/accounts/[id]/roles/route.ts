import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, AuthorizationError } from "@/lib/auth/authorization";
import { hasValidMutationOrigin } from "@/lib/auth/csrf";
import { writeSecurityAudit } from "@/lib/auth/audit";
import { enforceRateLimit, RateLimitError } from "@/lib/auth/rate-limit";
import { withRlsContext } from "@/lib/db/rls-context";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!hasValidMutationOrigin(request)) return NextResponse.json({ error: "Request origin rejected." }, { status: 403 });
  let auth;
  try { auth = await requirePermission("role.manage"); }
  catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message.includes("Authentication") ? 401 : 403 });
    return NextResponse.json({ error: "Unable to authorize this action." }, { status: 500 });
  }
  try { await enforceRateLimit(`role-grant:${auth.userId}`, "ADMIN_ROLE_GRANT", 60, 60 * 60); }
  catch (error) {
    if (error instanceof RateLimitError) return NextResponse.json({ error: error.message }, { status: 429, headers: { "Retry-After": "3600" } });
    return NextResponse.json({ error: "Role-management security controls are temporarily unavailable." }, { status: 503 });
  }
  let input: Record<string, unknown>;
  try { input = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const requestId = typeof input.registrationRequestId === "string" ? input.registrationRequestId : "";
  const validUntilInput = typeof input.validUntil === "string" ? new Date(input.validUntil) : null;
  const { id: targetUserId } = await context.params;
  if (!requestId || (validUntilInput && (Number.isNaN(validUntilInput.getTime()) || validUntilInput <= new Date()))) {
    return NextResponse.json({ error: "Provide an approved access-request ID and a valid optional expiry." }, { status: 400 });
  }
  const requestRecord = await prisma.registrationRequest.findUnique({ where: { id: requestId } });
  if (!requestRecord || requestRecord.status !== "APPROVED" || requestRecord.linkedUserId !== targetUserId ||
      !requestRecord.reviewedBy || requestRecord.reviewedBy === auth.userId || !requestRecord.reviewedAt) {
    return NextResponse.json({ error: "A separately approved access request for this user and role is required." }, { status: 403 });
  }
  if (requestRecord.requestedRoleCode === "SYSTEM_ADMIN" || requestRecord.requestedRoleCode === "STUDENT" || requestRecord.requestedRoleCode === "STAFF") {
    return NextResponse.json({ error: "This role cannot be granted through an access request." }, { status: 400 });
  }
  if (["OBSERVER", "AUDITOR"].includes(requestRecord.requestedRoleCode) &&
      (!validUntilInput || validUntilInput <= new Date())) {
    return NextResponse.json({ error: "Observer and auditor assignments must have an expiry date in the future." }, { status: 400 });
  }
  const target = await prisma.userAccount.findUnique({ where: { id: targetUserId }, select: { id: true, status: true, deletedAt: true } });
  if (!target || target.status !== "ACTIVE" || target.deletedAt) {
    return NextResponse.json({ error: "Roles can only be granted to active, non-deleted accounts." }, { status: 409 });
  }
  if (["VOTER", "CONTENDER"].includes(requestRecord.requestedRoleCode)) {
    const verifiedAffiliation = await prisma.institutionAffiliation.findFirst({
      where: {
        userId: targetUserId,
        verificationStatus: "VERIFIED",
        verifiedAt: { not: null },
        validFrom: { lte: new Date() },
        OR: [{ validUntil: null }, { validUntil: { gt: new Date() } }],
      },
      select: { id: true },
    });
    if (!verifiedAffiliation) return NextResponse.json({ error: "A current verified university affiliation is required before granting voter or contender access." }, { status: 403 });
  }
  if (requestRecord.requestedRoleCode === "CONTENDER") {
    const contestId = requestRecord.requestedScopeType === "CONTEST" ? requestRecord.requestedScopeId : null;
    const contest = contestId ? await prisma.contest.findUnique({ where: { id: contestId }, select: { id: true, electionId: true } }) : null;
    if (!contest) return NextResponse.json({ error: "A contender assignment requires a valid contest scope." }, { status: 400 });
    const qualification = await withRlsContext({
      userId: auth.userId, electionIds: [contest.electionId], canReviewNominations: true,
    }, (tx) => tx.candidatureQualification.findFirst({
      where: { candidateUserId: targetUserId, electionId: contest.electionId, contestId: contest.id, qualificationStatus: "QUALIFIED", OR: [{ validUntil: null }, { validUntil: { gt: new Date() } }] },
      select: { id: true },
    }));
    if (!qualification) return NextResponse.json({ error: "A current approved candidature qualification for this contest is required before granting contender access." }, { status: 403 });
  }
  if (requestRecord.requestedRoleCode === "VOTER") {
    if (requestRecord.requestedScopeType === "CONTEST") {
      const eligible = await withRlsContext({ userId: targetUserId }, (tx) => tx.voterEligibility.findFirst({ where: { voterRef: targetUserId, contestId: requestRecord.requestedScopeId, status: "ACTIVE" }, select: { id: true } }));
      if (!eligible) return NextResponse.json({ error: "Active voter eligibility for this contest is required before granting voter access." }, { status: 403 });
    } else if (requestRecord.requestedScopeType === "ELECTION") {
      const eligible = await withRlsContext({ userId: targetUserId }, (tx) => tx.voterEligibility.findFirst({ where: { voterRef: targetUserId, electionId: requestRecord.requestedScopeId, status: "ACTIVE" }, select: { id: true } }));
      if (!eligible) return NextResponse.json({ error: "Active voter eligibility for this election is required before granting voter access." }, { status: 403 });
    }
  }
  const role = await prisma.role.findUnique({ where: { code: requestRecord.requestedRoleCode }, select: { id: true } });
  if (!role) return NextResponse.json({ error: "The role is not configured." }, { status: 500 });

  try {
    const assignment = await prisma.userRole.create({
      data: {
        userId: targetUserId,
        roleId: role.id,
        scopeType: requestRecord.requestedScopeType,
        scopeId: requestRecord.requestedScopeId,
        grantedBy: auth.userId,
        approvedBy: requestRecord.reviewedBy,
        sourceRequestId: requestRecord.id,
        validFrom: new Date(),
        validUntil: validUntilInput,
      },
      select: { id: true, scopeType: true, scopeId: true, validFrom: true, validUntil: true },
    });
    await writeSecurityAudit({ actor: `user:${auth.userId}`, action: "ROLE_GRANT", target: targetUserId, outcome: "SUCCESS", correlationRef: requestRecord.requestedRoleCode });
    return NextResponse.json({ ok: true, assignment }, { status: 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("Unique constraint") || message.includes("unique constraint")) return NextResponse.json({ error: "This active role assignment already exists." }, { status: 409 });
    return NextResponse.json({ error: "The role assignment could not be saved." }, { status: 500 });
  }
}
