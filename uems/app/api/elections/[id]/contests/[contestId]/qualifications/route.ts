import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthContext } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/authorization";
import { hasValidMutationOrigin } from "@/lib/auth/csrf";
import { enforceRateLimit, RateLimitError } from "@/lib/auth/rate-limit";
import { setRlsContextOnTransaction } from "@/lib/db/rls-context";

export const runtime = "nodejs";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(_request: Request, context: { params: Promise<{ id: string; contestId: string }> }) {
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: "Authentication is required." }, { status: 401 });
  const { id: electionId, contestId } = await context.params;
  if (!uuidPattern.test(electionId) || !uuidPattern.test(contestId)) return NextResponse.json({ error: "Contest not found." }, { status: 404 });
  if (!hasPermission(auth, "nomination.review", { scopeType: "CONTEST", scopeId: contestId }) &&
      !hasPermission(auth, "nomination.review", { scopeType: "ELECTION", scopeId: electionId })) {
    return NextResponse.json({ error: "You are not authorized to view candidature qualifications for this contest." }, { status: 403 });
  }
  const rlsScope = hasPermission(auth, "nomination.review", { scopeType: "ELECTION", scopeId: electionId })
    ? { userId: auth.userId, electionIds: [electionId], canReviewNominations: true }
    : { userId: auth.userId, contestId, canReviewNominations: true };
  const qualifications = await prisma.$transaction(async (tx) => {
    await setRlsContextOnTransaction(tx, rlsScope);
    return tx.candidatureQualification.findMany({
      where: { electionId, contestId },
      orderBy: { createdAt: "desc" },
      take: 200,
      select: {
        id: true, candidateUserId: true, qualificationStatus: true, qualificationRef: true,
        reviewedBy: true, reviewedAt: true, validUntil: true, notesPrivate: true, createdAt: true,
        candidateUserIdRelation: { select: { fullName: true } },
      },
    });
  });
  return NextResponse.json({ qualifications });
}

export async function POST(request: Request, context: { params: Promise<{ id: string; contestId: string }> }) {
  if (!hasValidMutationOrigin(request)) return NextResponse.json({ error: "Request origin rejected." }, { status: 403 });
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: "Authentication is required." }, { status: 401 });
  const { id: electionId, contestId } = await context.params;
  if (!uuidPattern.test(electionId) || !uuidPattern.test(contestId)) return NextResponse.json({ error: "Contest not found." }, { status: 404 });
  if (!hasPermission(auth, "nomination.review", { scopeType: "CONTEST", scopeId: contestId }) &&
      !hasPermission(auth, "nomination.review", { scopeType: "ELECTION", scopeId: electionId })) {
    return NextResponse.json({ error: "You are not authorized to manage candidature qualifications for this contest." }, { status: 403 });
  }
  const rlsScope = hasPermission(auth, "nomination.review", { scopeType: "ELECTION", scopeId: electionId })
    ? { userId: auth.userId, electionIds: [electionId], canReviewNominations: true }
    : { userId: auth.userId, contestId, canReviewNominations: true };
  try { await enforceRateLimit("qualification-create:" + auth.userId, "QUALIFICATION_CREATE", 40, 3600); }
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
  const candidateUserId = typeof input.candidateUserId === "string" ? input.candidateUserId : "";
  const qualificationRef = typeof input.qualificationRef === "string" ? input.qualificationRef.trim() : null;
  if (!uuidPattern.test(candidateUserId) || (qualificationRef && qualificationRef.length > 150)) return NextResponse.json({ error: "Provide a valid candidate account and qualification reference." }, { status: 400 });
  if (candidateUserId === auth.userId) return NextResponse.json({ error: "You cannot create or approve your own candidature qualification." }, { status: 403 });

  try {
    const qualification = await prisma.$transaction(async (tx) => {
      const contest = await tx.contest.findFirst({ where: { id: contestId, electionId }, select: { id: true, electionId: true } });
      if (!contest) throw new Error("CONTEST_NOT_FOUND");
      const election = await tx.election.findUnique({ where: { id: electionId }, select: { state: true } });
      if (!election || !["DRAFT", "PENDING_APPROVAL", "SCHEDULED"].includes(election.state)) throw new Error("ELECTION_LOCKED");
      await setRlsContextOnTransaction(tx, rlsScope);
      const candidate = await tx.userAccount.findFirst({
        where: { id: candidateUserId, status: "ACTIVE", deletedAt: null },
        select: { id: true },
      });
      if (!candidate) throw new Error("CANDIDATE_NOT_ACTIVE");
      const now = new Date();
      const affiliation = await tx.institutionAffiliation.findFirst({
        where: {
          userId: candidateUserId, verificationStatus: "VERIFIED", verifiedAt: { not: null }, validFrom: { lte: now },
          OR: [{ validUntil: null }, { validUntil: { gt: now } }],
        },
        select: { id: true },
      });
      if (!affiliation) throw new Error("AFFILIATION_NOT_VERIFIED");
      const existing = await tx.candidatureQualification.findFirst({
        where: { electionId, contestId, candidateUserId, qualificationStatus: { in: ["PENDING", "QUALIFIED"] }, OR: [{ validUntil: null }, { validUntil: { gt: now } }] },
        select: { id: true },
      });
      if (existing) throw new Error("QUALIFICATION_EXISTS");
      const created = await tx.candidatureQualification.create({
        data: { electionId, contestId, candidateUserId, qualificationStatus: "PENDING", qualificationRef: qualificationRef || null },
        select: { id: true, electionId: true, contestId: true, candidateUserId: true, qualificationStatus: true, qualificationRef: true, createdAt: true },
      });
      await tx.$executeRawUnsafe(
        "INSERT INTO audit.audit_event (actor, action, target, outcome, correlation_ref) VALUES ($1, $2, $3, $4, $5)",
        "user:" + auth.userId, "CANDIDATURE_QUALIFICATION_CREATE", created.id, "SUCCESS", electionId
      );
      return created;
    }, { isolationLevel: "Serializable", maxWait: 5000, timeout: 15000 });
    return NextResponse.json({ ok: true, qualification }, { status: 201 });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    const messages: Record<string, { status: number; message: string }> = {
      CONTEST_NOT_FOUND: { status: 404, message: "Contest not found in this election." },
      ELECTION_LOCKED: { status: 409, message: "Candidature qualifications cannot be changed in the election's current state." },
      CANDIDATE_NOT_ACTIVE: { status: 404, message: "The candidate account is not active." },
      AFFILIATION_NOT_VERIFIED: { status: 403, message: "A current verified university affiliation is required." },
      QUALIFICATION_EXISTS: { status: 409, message: "A pending or current approved qualification already exists for this candidate and contest." },
    };
    if (messages[code]) return NextResponse.json({ error: messages[code].message }, { status: messages[code].status });
    const dbCode = typeof error === "object" && error !== null && "code" in error ? String((error as { code: unknown }).code) : "";
    if (dbCode === "P2034") return NextResponse.json({ error: "Qualification records changed concurrently. Refresh and try again." }, { status: 409 });
    return NextResponse.json({ error: "The candidature qualification could not be created." }, { status: 500 });
  }
}
