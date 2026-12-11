import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthContext } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/authorization";
import { hasValidMutationOrigin } from "@/lib/auth/csrf";
import { enforceRateLimit, RateLimitError } from "@/lib/auth/rate-limit";
import { setRlsContextOnTransaction } from "@/lib/db/rls-context";

export const runtime = "nodejs";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function PATCH(request: Request, context: { params: Promise<{ id: string; contestId: string; qualificationId: string }> }) {
  if (!hasValidMutationOrigin(request)) return NextResponse.json({ error: "Request origin rejected." }, { status: 403 });
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: "Authentication is required." }, { status: 401 });
  const { id: electionId, contestId, qualificationId } = await context.params;
  if (![electionId, contestId, qualificationId].every((value) => uuidPattern.test(value))) return NextResponse.json({ error: "Qualification not found." }, { status: 404 });
  if (!hasPermission(auth, "nomination.review", { scopeType: "CONTEST", scopeId: contestId }) &&
      !hasPermission(auth, "nomination.review", { scopeType: "ELECTION", scopeId: electionId })) {
    return NextResponse.json({ error: "You are not authorized to review this qualification." }, { status: 403 });
  }
  const rlsScope = hasPermission(auth, "nomination.review", { scopeType: "ELECTION", scopeId: electionId })
    ? { userId: auth.userId, electionIds: [electionId], canReviewNominations: true }
    : { userId: auth.userId, contestId, canReviewNominations: true };
  try { await enforceRateLimit("qualification-decision:" + auth.userId, "QUALIFICATION_DECISION", 60, 3600); }
  catch (error) {
    if (error instanceof RateLimitError) return NextResponse.json({ error: error.message }, { status: 429, headers: { "Retry-After": "3600" } });
    return NextResponse.json({ error: "Qualification security controls are temporarily unavailable." }, { status: 503 });
  }

  let input: Record<string, unknown>;
  try {
    if (Number(request.headers.get("content-length") || "0") > 8192) return NextResponse.json({ error: "Request is too large." }, { status: 413 });
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    input = body as Record<string, unknown>;
  } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }

  const decision = input.decision;
  const reason = typeof input.reason === "string" ? input.reason.trim() : "";
  const validUntil = input.validUntil === undefined || input.validUntil === null || input.validUntil === ""
    ? null : typeof input.validUntil === "string" ? new Date(input.validUntil) : new Date(Number.NaN);
  if ((decision !== "QUALIFIED" && decision !== "REJECTED") || reason.length < 5 || reason.length > 1000) return NextResponse.json({ error: "Choose Qualified or Rejected and provide a reason between 5 and 1,000 characters." }, { status: 400 });
  if (validUntil && (Number.isNaN(validUntil.getTime()) || validUntil <= new Date())) return NextResponse.json({ error: "Qualification expiry must be a valid future date." }, { status: 400 });

  try {
    const result = await prisma.$transaction(async (tx) => {
      await setRlsContextOnTransaction(tx, rlsScope);
      const qualification = await tx.candidatureQualification.findFirst({
        where: { id: qualificationId, electionId, contestId },
        select: { id: true, candidateUserId: true, qualificationStatus: true },
      });
      if (!qualification) throw new Error("NOT_FOUND");
      if (qualification.candidateUserId === auth.userId) throw new Error("SELF_REVIEW");
      if (qualification.qualificationStatus !== "PENDING") throw new Error("NOT_PENDING");
      const updated = await tx.candidatureQualification.updateMany({
        where: { id: qualificationId, electionId, contestId, qualificationStatus: "PENDING", candidateUserId: { not: auth.userId } },
        data: { qualificationStatus: decision, reviewedBy: auth.userId, reviewedAt: new Date(), validUntil: decision === "QUALIFIED" ? validUntil : null, notesPrivate: reason },
      });
      if (updated.count !== 1) throw new Error("CONCURRENT_CHANGE");
      await tx.$executeRawUnsafe(
        "INSERT INTO audit.audit_event (actor, action, target, outcome, correlation_ref) VALUES ($1, $2, $3, $4, $5)",
        "user:" + auth.userId, "CANDIDATURE_QUALIFICATION_DECISION", qualificationId, "SUCCESS", decision
      );
      return { qualificationId, decision, validUntil: decision === "QUALIFIED" ? validUntil : null };
    }, { isolationLevel: "Serializable", maxWait: 5000, timeout: 15000 });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    const messages: Record<string, { status: number; message: string }> = {
      NOT_FOUND: { status: 404, message: "Qualification not found." },
      SELF_REVIEW: { status: 403, message: "You cannot review your own candidature qualification." },
      NOT_PENDING: { status: 409, message: "Only pending qualifications can be reviewed." },
      CONCURRENT_CHANGE: { status: 409, message: "The qualification changed concurrently. Refresh and try again." },
    };
    if (messages[code]) return NextResponse.json({ error: messages[code].message }, { status: messages[code].status });
    const dbCode = typeof error === "object" && error !== null && "code" in error ? String((error as { code: unknown }).code) : "";
    if (dbCode === "P2034") return NextResponse.json({ error: "The qualification changed concurrently. Refresh and try again." }, { status: 409 });
    return NextResponse.json({ error: "The qualification decision could not be saved." }, { status: 500 });
  }
}
