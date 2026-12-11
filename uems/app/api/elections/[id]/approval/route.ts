import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthContext, type AuthContext } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/authorization";
import { hasValidMutationOrigin } from "@/lib/auth/csrf";
import { enforceRateLimit, RateLimitError } from "@/lib/auth/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!hasValidMutationOrigin(request)) return NextResponse.json({ error: "Request origin rejected." }, { status: 403 });
  const auth: AuthContext | null = await getAuthContext();
  if (!auth) return NextResponse.json({ error: "Authentication is required." }, { status: 401 });
  const { id } = await context.params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) return NextResponse.json({ error: "Election not found." }, { status: 404 });
  if (!hasPermission(auth, "election.approve", { scopeType: "ELECTION", scopeId: id })) return NextResponse.json({ error: "You are not authorized to approve this election." }, { status: 403 });
  try { await enforceRateLimit(`election-approval:${auth.userId}`, "ELECTION_APPROVAL", 40, 3600); }
  catch (error) {
    if (error instanceof RateLimitError) return NextResponse.json({ error: error.message }, { status: 429, headers: { "Retry-After": "3600" } });
    return NextResponse.json({ error: "Election security controls are temporarily unavailable." }, { status: 503 });
  }

  let input: Record<string, unknown>;
  try {
    if (Number(request.headers.get("content-length") || "0") > 4096) return NextResponse.json({ error: "Request is too large." }, { status: 413 });
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    input = body as Record<string, unknown>;
  } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }

  const decision = input.decision;
  const reason = typeof input.reason === "string" ? input.reason.trim() : "";
  if ((decision !== "APPROVED" && decision !== "RETURNED") || reason.length < 5 || reason.length > 1000) {
    return NextResponse.json({ error: "Choose Approved or Returned and provide a reason between 5 and 1,000 characters." }, { status: 400 });
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ state: string }>>`SELECT state::text AS state FROM election.election WHERE id = ${id}::uuid FOR UPDATE`;
      if (!locked.length || locked[0].state !== "PENDING_APPROVAL") throw new Error("STATE_CONFLICT");
      const pending = await tx.approval.findFirst({
        where: { electionId: id, subjectType: "ELECTION_CONFIG", subjectId: id, decision: "PENDING" },
        select: { id: true, requestedBy: true },
      });
      if (!pending) throw new Error("APPROVAL_NOT_FOUND");
      if (pending.requestedBy === auth.userId) throw new Error("SEPARATION_OF_DUTIES");
      if (decision === "APPROVED") {
        const config = await tx.electionConfig.findUnique({ where: { electionId: id }, select: { updatedBy: true, status: true } });
        if (!config || config.status !== "DRAFT") throw new Error("CONFIGURATION_INCOMPLETE");
        if (config.updatedBy === auth.userId) throw new Error("SEPARATION_OF_DUTIES");
        const configUpdated = await tx.electionConfig.updateMany({
          where: { electionId: id, status: "DRAFT", updatedBy: { not: auth.userId } },
          data: { status: "ACTIVE", approvedBy: auth.userId, activatedAt: new Date() },
        });
        if (configUpdated.count !== 1) throw new Error("CONFIGURATION_CONFLICT");
        const stateUpdated = await tx.election.updateMany({ where: { id, state: "PENDING_APPROVAL" }, data: { state: "SCHEDULED" } });
        if (stateUpdated.count !== 1) throw new Error("STATE_CONFLICT");
      } else {
        const stateUpdated = await tx.election.updateMany({ where: { id, state: "PENDING_APPROVAL" }, data: { state: "DRAFT" } });
        if (stateUpdated.count !== 1) throw new Error("STATE_CONFLICT");
      }
      const decided = await tx.approval.updateMany({
        where: { id: pending.id, decision: "PENDING" },
        data: { decision, approvedBy: auth.userId, reason, decidedAt: new Date() },
      });
      if (decided.count !== 1) throw new Error("APPROVAL_CONFLICT");
      await tx.$executeRaw`INSERT INTO audit.audit_event (actor, action, target, outcome, correlation_ref)
        VALUES (${`user:${auth.userId}`}, 'ELECTION_CONFIG_DECISION', ${id}, 'SUCCESS', ${decision})`;
      return { electionId: id, state: decision === "APPROVED" ? "SCHEDULED" : "DRAFT", decision };
    }, { isolationLevel: "Serializable", maxWait: 5000, timeout: 15000 });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    const messages: Record<string, string> = {
      STATE_CONFLICT: "This election is no longer awaiting configuration approval.",
      APPROVAL_NOT_FOUND: "No pending configuration approval was found.",
      SEPARATION_OF_DUTIES: "The person who submitted or last updated the configuration cannot approve it.",
      CONFIGURATION_INCOMPLETE: "The election configuration is not ready for approval.",
      CONFIGURATION_CONFLICT: "The configuration changed during approval. Refresh and try again.",
      APPROVAL_CONFLICT: "The approval decision changed concurrently. Refresh and try again.",
    };
    if (messages[code]) return NextResponse.json({ error: messages[code] }, { status: 409 });
    return NextResponse.json({ error: "The approval decision could not be saved." }, { status: 500 });
  }
}
