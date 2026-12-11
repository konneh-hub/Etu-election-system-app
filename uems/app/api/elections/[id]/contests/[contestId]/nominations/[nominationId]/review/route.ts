import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthContext } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/authorization";
import { hasValidMutationOrigin } from "@/lib/auth/csrf";
import { enforceRateLimit, RateLimitError } from "@/lib/auth/rate-limit";
import { setRlsContextOnTransaction } from "@/lib/db/rls-context";
import { isAllowedNominationTransition, type NominationStatus } from "@/lib/elections/nomination-workflow";

export const runtime = "nodejs";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type Decision = "UNDER_REVIEW" | "APPROVED" | "REJECTED" | "NEEDS_CORRECTION";

export async function PATCH(request: Request, context: { params: Promise<{ id: string; contestId: string; nominationId: string }> }) {
  if (!hasValidMutationOrigin(request)) return NextResponse.json({ error: "Request origin rejected." }, { status: 403 });
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: "Authentication is required." }, { status: 401 });
  const { id: electionId, contestId, nominationId } = await context.params;
  if (![electionId, contestId, nominationId].every((value) => uuidPattern.test(value))) return NextResponse.json({ error: "Nomination not found." }, { status: 404 });
  if (!hasPermission(auth, "nomination.review", { scopeType: "CONTEST", scopeId: contestId })) return NextResponse.json({ error: "You are not authorized to review nominations for this contest." }, { status: 403 });

  let input: Record<string, unknown>;
  try {
    if (Number(request.headers.get("content-length") || "0") > 8192) return NextResponse.json({ error: "Request is too large." }, { status: 413 });
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    input = body as Record<string, unknown>;
  } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const decision = input.decision as Decision;
  const reason = typeof input.reason === "string" ? input.reason.trim() : "";
  if (!["UNDER_REVIEW", "APPROVED", "REJECTED", "NEEDS_CORRECTION"].includes(String(decision)) || reason.length < 5 || reason.length > 1000) {
    return NextResponse.json({ error: "Choose a valid review action and provide a reason between 5 and 1,000 characters." }, { status: 400 });
  }
  try { await enforceRateLimit("nomination-review:" + auth.userId, "NOMINATION_REVIEW", 100, 3600); }
  catch (error) {
    if (error instanceof RateLimitError) return NextResponse.json({ error: error.message }, { status: 429, headers: { "Retry-After": "3600" } });
    return NextResponse.json({ error: "Nomination review security controls are temporarily unavailable." }, { status: 503 });
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      await setRlsContextOnTransaction(tx, { userId: auth.userId, contestId, canReviewNominations: true });
      const nomination = await tx.nomination.findFirst({
        where: { id: nominationId, contestId, contestIdRelation: { electionId } },
        select: { id: true, applicantRef: true, status: true },
      });
      if (!nomination) throw new Error("NOT_FOUND");
      if (nomination.applicantRef === auth.userId) throw new Error("SELF_REVIEW");
      if (!isAllowedNominationTransition("REVIEWER", nomination.status as NominationStatus, decision)) throw new Error("INVALID_TRANSITION");
      const history = await tx.nominationHistory.create({
        data: { nominationId, fromStatus: nomination.status, toStatus: decision, reviewerId: auth.userId, reason },
        select: { id: true },
      });
      const updated = await tx.nomination.updateMany({
        where: { id: nominationId, contestId, status: nomination.status },
        data: { status: decision },
      });
      if (updated.count !== 1) throw new Error("CONCURRENT_CHANGE");
      await tx.$executeRawUnsafe(
        "INSERT INTO audit.audit_event (actor, action, target, outcome, correlation_ref) VALUES ($1, $2, $3, $4, $5)",
        "user:" + auth.userId, "NOMINATION_REVIEW_DECISION", nominationId, "SUCCESS", decision
      );
      return { nominationId, decision, historyId: history.id.toString() };
    }, { isolationLevel: "Serializable", maxWait: 5000, timeout: 15000 });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    const messages: Record<string, { status: number; message: string }> = {
      NOT_FOUND: { status: 404, message: "Nomination not found in this contest." },
      SELF_REVIEW: { status: 403, message: "You cannot review your own nomination." },
      INVALID_TRANSITION: { status: 409, message: "Only submitted nominations can enter review; only nominations under review can be approved, rejected, or returned for correction." },
      CONCURRENT_CHANGE: { status: 409, message: "The nomination changed concurrently. Refresh and try again." },
    };
    if (messages[code]) return NextResponse.json({ error: messages[code].message }, { status: messages[code].status });
    const dbCode = typeof error === "object" && error !== null && "code" in error ? String((error as { code: unknown }).code) : "";
    if (dbCode === "P2034" || (error instanceof Error && /nomination_history record/i.test(error.message))) return NextResponse.json({ error: "The nomination transition conflicts with a current database rule. Refresh and try again." }, { status: 409 });
    return NextResponse.json({ error: "The nomination review decision could not be saved." }, { status: 500 });
  }
}
