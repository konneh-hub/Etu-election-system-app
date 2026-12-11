import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, AuthorizationError, hasPermission } from "@/lib/auth/authorization";
import { getAuthContext } from "@/lib/auth/session";
import { hasValidMutationOrigin } from "@/lib/auth/csrf";
import { enforceRateLimit, RateLimitError } from "@/lib/auth/rate-limit";
import { setRlsContextOnTransaction } from "@/lib/db/rls-context";

export const runtime = "nodejs";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(_request: Request, context: { params: Promise<{ id: string; contestId: string }> }) {
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: "Authentication is required." }, { status: 401 });
  const { id: electionId, contestId } = await context.params;
  if (![electionId, contestId].every((value) => uuidPattern.test(value))) return NextResponse.json({ error: "Contest not found." }, { status: 404 });
  if (hasPermission(auth, "nomination.review", { scopeType: "CONTEST", scopeId: contestId })) {
    const nominations = await prisma.$transaction(async (tx) => {
      await setRlsContextOnTransaction(tx, { userId: auth.userId, contestId, canReviewNominations: true });
      return tx.nomination.findMany({
        where: { contestId, contestIdRelation: { electionId } },
        orderBy: [{ submittedAt: "asc" }, { createdAt: "asc" }],
        take: 200,
        select: {
          id: true, applicantRef: true, status: true, manifesto: true, submittedAt: true, createdAt: true, updatedAt: true,
          applicantRefRelation: { select: { fullName: true } },
          history: { orderBy: { at: "asc" }, select: { fromStatus: true, toStatus: true, reason: true, reviewerId: true, at: true } },
        },
      });
    });
    return NextResponse.json({ nominations });
  }
  if (!hasPermission(auth, "nomination.status.read", { scopeType: "CONTEST", scopeId: contestId }) &&
      !hasPermission(auth, "nomination.submit", { scopeType: "CONTEST", scopeId: contestId })) {
    return NextResponse.json({ error: "You are not authorized to view this nomination." }, { status: 403 });
  }
  const nomination = await prisma.$transaction(async (tx) => {
    await setRlsContextOnTransaction(tx, { userId: auth.userId, contestId });
    return tx.nomination.findFirst({
      where: { contestId, applicantRef: auth.userId, contestIdRelation: { electionId } },
      select: {
        id: true, status: true, manifesto: true, photoRef: true, submittedAt: true, createdAt: true, updatedAt: true,
        history: { orderBy: { at: "asc" }, select: { fromStatus: true, toStatus: true, reason: true, at: true } },
      },
    });
  });
  return NextResponse.json({ nomination });
}

export async function POST(request: Request, context: { params: Promise<{ id: string; contestId: string }> }) {
  if (!hasValidMutationOrigin(request)) return NextResponse.json({ error: "Request origin rejected." }, { status: 403 });
  const { id: electionId, contestId } = await context.params;
  if (![electionId, contestId].every((value) => uuidPattern.test(value))) return NextResponse.json({ error: "Contest not found." }, { status: 404 });
  let auth;
  try { auth = await requirePermission("nomination.submit", { scopeType: "CONTEST", scopeId: contestId }); }
  catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message.includes("Authentication") ? 401 : 403 });
    return NextResponse.json({ error: "Unable to authorize this nomination." }, { status: 500 });
  }

  let input: Record<string, unknown>;
  try {
    if (Number(request.headers.get("content-length") || "0") > 24_576) return NextResponse.json({ error: "Request is too large." }, { status: 413 });
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    input = body as Record<string, unknown>;
  } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const action = input.action;
  const manifesto = typeof input.manifesto === "string" ? input.manifesto.trim() : "";
  if (action !== "SAVE_DRAFT" && action !== "SUBMIT") return NextResponse.json({ error: "Choose Save draft or Submit nomination." }, { status: 400 });
  if (manifesto.length > 10000) return NextResponse.json({ error: "Manifesto must be 10,000 characters or fewer." }, { status: 400 });

  try { await enforceRateLimit("nomination-submit:" + auth.userId, "NOMINATION_SUBMISSION", 20, 3600); }
  catch (error) {
    if (error instanceof RateLimitError) return NextResponse.json({ error: error.message }, { status: 429, headers: { "Retry-After": "3600" } });
    return NextResponse.json({ error: "Nomination security controls are temporarily unavailable." }, { status: 503 });
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const contest = await tx.contest.findFirst({
        where: { id: contestId, electionId },
        select: { id: true, electionId: true },
      });
      if (!contest) throw new Error("CONTEST_NOT_FOUND");
      const election = await tx.election.findUnique({
        where: { id: electionId },
        select: { state: true, nominationOpen: true, nominationClose: true },
      });
      const now = new Date();
      if (!election || election.state !== "SCHEDULED" || !election.nominationOpen || !election.nominationClose ||
          election.nominationOpen > now || election.nominationClose <= now) throw new Error("NOMINATION_WINDOW_CLOSED");

      await setRlsContextOnTransaction(tx, { userId: auth.userId, electionIds: [electionId], contestId, canSubmitNomination: true });
      const affiliation = await tx.institutionAffiliation.findFirst({
        where: {
          userId: auth.userId, verificationStatus: "VERIFIED", verifiedAt: { not: null }, validFrom: { lte: now },
          OR: [{ validUntil: null }, { validUntil: { gt: now } }],
        },
        select: { id: true },
      });
      if (!affiliation) throw new Error("AFFILIATION_NOT_VERIFIED");
      const qualification = await tx.candidatureQualification.findFirst({
        where: {
          electionId, contestId, candidateUserId: auth.userId, qualificationStatus: "QUALIFIED",
          OR: [{ validUntil: null }, { validUntil: { gt: now } }],
        },
        select: { id: true },
      });
      if (!qualification) throw new Error("QUALIFICATION_REQUIRED");

      let nomination = await tx.nomination.findFirst({
        where: { contestId, applicantRef: auth.userId },
        select: { id: true, status: true },
      });
      if (!nomination) {
        nomination = await tx.nomination.create({
          data: { contestId, applicantRef: auth.userId, status: "DRAFT", manifesto: manifesto || null, qualificationId: qualification.id },
          select: { id: true, status: true },
        });
      } else {
        if (!["DRAFT", "NEEDS_CORRECTION"].includes(nomination.status)) throw new Error("NOMINATION_ALREADY_SUBMITTED");
        const changed = await tx.nomination.updateMany({
          where: { id: nomination.id, applicantRef: auth.userId, status: nomination.status },
          data: { manifesto: manifesto || null, qualificationId: qualification.id },
        });
        if (changed.count !== 1) throw new Error("CONCURRENT_CHANGE");
      }

      if (action === "SUBMIT") {
        const fromStatus = nomination.status;
        await tx.nominationHistory.create({
          data: {
            nominationId: nomination.id, fromStatus, toStatus: "SUBMITTED",
            reviewerId: auth.userId,
            reason: fromStatus === "NEEDS_CORRECTION" ? "Candidate resubmitted the nomination after requested corrections." : "Candidate submitted the nomination for review.",
          },
        });
        const changed = await tx.nomination.updateMany({
          where: { id: nomination.id, applicantRef: auth.userId, status: fromStatus },
          data: { status: "SUBMITTED", submittedAt: now },
        });
        if (changed.count !== 1) throw new Error("CONCURRENT_CHANGE");
        nomination = { ...nomination, status: "SUBMITTED" };
      }
      await tx.$executeRawUnsafe(
        "INSERT INTO audit.audit_event (actor, action, target, outcome, correlation_ref) VALUES ($1, $2, $3, $4, $5)",
        "user:" + auth.userId, action === "SUBMIT" ? "NOMINATION_SUBMIT" : "NOMINATION_DRAFT_SAVE",
        nomination.id, "SUCCESS", contestId
      );
      return { nominationId: nomination.id, status: nomination.status, submitted: action === "SUBMIT" };
    }, { isolationLevel: "Serializable", maxWait: 5000, timeout: 20000 });
    return NextResponse.json({ ok: true, ...result }, { status: result.submitted ? 201 : 200 });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    const messages: Record<string, { status: number; message: string }> = {
      CONTEST_NOT_FOUND: { status: 404, message: "Contest not found in this election." },
      NOMINATION_WINDOW_CLOSED: { status: 409, message: "Nominations can only be saved or submitted during the approved nomination period of a scheduled election." },
      AFFILIATION_NOT_VERIFIED: { status: 403, message: "A current verified university affiliation is required." },
      QUALIFICATION_REQUIRED: { status: 403, message: "A current approved candidature qualification is required for this contest." },
      NOMINATION_ALREADY_SUBMITTED: { status: 409, message: "This nomination is already submitted or has a final decision." },
      CONCURRENT_CHANGE: { status: 409, message: "The nomination changed concurrently. Refresh and try again." },
    };
    if (messages[code]) return NextResponse.json({ error: messages[code].message }, { status: messages[code].status });
    const dbCode = typeof error === "object" && error !== null && "code" in error ? String((error as { code: unknown }).code) : "";
    if (dbCode === "P2002" || dbCode === "P2034") return NextResponse.json({ error: "A nomination already exists or was changed concurrently. Refresh and try again." }, { status: 409 });
    return NextResponse.json({ error: "The nomination could not be saved." }, { status: 500 });
  }
}
