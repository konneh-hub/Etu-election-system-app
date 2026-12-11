import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthContext } from "@/lib/auth/session";
import { hasValidMutationOrigin } from "@/lib/auth/csrf";
import { writeSecurityAudit } from "@/lib/auth/audit";
import { enforceRateLimit, RateLimitError } from "@/lib/auth/rate-limit";


export const runtime = "nodejs";

const allowedRoleCodes = new Set(["ELECTION_ADMIN", "ELECTION_COMMITTEE", "VOTER", "CONTENDER", "OBSERVER", "AUDITOR", "SUPPORT_OFFICER"]);

export async function POST(request: Request) {
  if (!hasValidMutationOrigin(request)) return NextResponse.json({ error: "Request origin rejected." }, { status: 403 });
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: "Authentication is required." }, { status: 401 });
  try { await enforceRateLimit(`access-request:${auth.userId}`, "AUTH_ACCESS_REQUEST", 5, 60 * 60); }
  catch (error) {
    if (error instanceof RateLimitError) return NextResponse.json({ error: error.message }, { status: 429, headers: { "Retry-After": "3600" } });
    return NextResponse.json({ error: "Access-request security controls are temporarily unavailable." }, { status: 503 });
  }

  let input: Record<string, unknown>;
  try { input = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const roleCode = typeof input.roleCode === "string" ? input.roleCode : "";
  const scopeType = input.scopeType;
  const scopeId = typeof input.scopeId === "string" ? input.scopeId : null;
  const purpose = typeof input.purpose === "string" ? input.purpose.trim() : "";
  if (!allowedRoleCodes.has(roleCode) || !["GLOBAL", "ELECTION", "FACULTY", "CONTEST"].includes(String(scopeType)) || purpose.length < 10 || purpose.length > 1000) {
    return NextResponse.json({ error: "Provide a permitted role, valid scope and a reason for the request." }, { status: 400 });
  }
  const isGlobal = scopeType === "GLOBAL";
  if ((isGlobal && scopeId !== null) || (!isGlobal && !scopeId)) return NextResponse.json({ error: "The selected scope is invalid." }, { status: 400 });
  const scopeIsValid =
    (roleCode === "CONTENDER" && scopeType === "CONTEST") ||
    (roleCode === "VOTER" && ["ELECTION", "CONTEST"].includes(String(scopeType))) ||
    (["ELECTION_ADMIN", "ELECTION_COMMITTEE", "OBSERVER"].includes(roleCode) && scopeType === "ELECTION") ||
    (roleCode === "AUDITOR" && ["ELECTION", "FACULTY"].includes(String(scopeType))) ||
    (roleCode === "SUPPORT_OFFICER" && ["GLOBAL", "FACULTY"].includes(String(scopeType)));
  if (!scopeIsValid) {
    return NextResponse.json({ error: "This role requires a specific approved scope. System administrator, student and staff roles cannot be requested here." }, { status: 400 });
  }
  if (scopeType === "ELECTION" && !(await prisma.election.findUnique({ where: { id: scopeId! }, select: { id: true } }))) {
    return NextResponse.json({ error: "The selected election scope does not exist." }, { status: 400 });
  }
  if (scopeType === "CONTEST" && !(await prisma.contest.findUnique({ where: { id: scopeId! }, select: { id: true } }))) {
    return NextResponse.json({ error: "The selected contest scope does not exist." }, { status: 400 });
  }

  const role = await prisma.role.findUnique({ where: { code: roleCode }, select: { code: true } });
  if (!role) return NextResponse.json({ error: "The requested role is not configured." }, { status: 500 });
  try {
    const previous = await prisma.registrationRequest.findFirst({
      where: { email: auth.email, linkedUserId: auth.userId, status: "CHANGES_REQUESTED" },
      select: { id: true },
    });
    const data = {
      email: auth.email,
      fullName: auth.fullName,
      requestedRoleCode: roleCode,
      requestedScopeType: scopeType as "GLOBAL" | "ELECTION" | "FACULTY" | "CONTEST",
      requestedScopeId: scopeId,
      purpose,
      linkedUserId: auth.userId,
      status: "PENDING_REVIEW" as const,
      reviewedBy: null,
      reviewedAt: null,
      decisionReason: null,
    };
    const created = previous
      ? await prisma.registrationRequest.update({
          where: { id: previous.id },
          data,
          select: { id: true, requestedRoleCode: true, requestedScopeType: true, requestedScopeId: true, status: true, createdAt: true },
        })
      : await prisma.registrationRequest.create({
          data,
          select: { id: true, requestedRoleCode: true, requestedScopeType: true, requestedScopeId: true, status: true, createdAt: true },
        });
    await writeSecurityAudit({ actor: `user:${auth.userId}`, action: previous ? "ACCESS_REQUEST_RESUBMIT" : "ACCESS_REQUEST_CREATE", target: created.id, outcome: "SUCCESS" });
    return NextResponse.json({ ok: true, request: created }, { status: previous ? 200 : 201 });
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("Unique constraint") || message.includes("unique constraint")) {
      return NextResponse.json({ error: "An open access request already exists for this account." }, { status: 409 });
    }
    return NextResponse.json({ error: "The access request could not be saved." }, { status: 500 });
  }
}
