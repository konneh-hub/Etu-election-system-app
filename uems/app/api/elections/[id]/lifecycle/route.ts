import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthContext, type AuthContext } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/authorization";
import { hasValidMutationOrigin } from "@/lib/auth/csrf";
import { enforceRateLimit, RateLimitError } from "@/lib/auth/rate-limit";
import { setRlsContextOnTransaction } from "@/lib/db/rls-context";
import type { Prisma } from "@prisma/client";

export const runtime = "nodejs";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type LifecycleAction = "REQUEST_OPEN" | "DECIDE_OPEN" | "OPEN" | "CLOSE" | "START_RESULTS";

async function checkOpeningReadiness(tx: Prisma.TransactionClient, electionId: string, actorId: string) {
  const election = await tx.election.findUnique({
    where: { id: electionId },
    include: { contests: { select: { id: true, position: true } }, configuration: true },
  });
  if (!election) throw new Error("NOT_FOUND");
  if (!election.configuration || election.configuration.status !== "ACTIVE" || !election.configuration.approvedBy || !election.configuration.activatedAt) throw new Error("CONFIGURATION_NOT_APPROVED");
  if (election.contests.length === 0) throw new Error("NO_CONTESTS");

  const pendingVoterRollApproval = await tx.approval.findFirst({
    where: { electionId, subjectType: "VOTER_ROLL", decision: "PENDING" },
    select: { id: true },
  });
  if (pendingVoterRollApproval) throw new Error("VOTER_ROLL_PENDING");
  const confirmedBatch = await tx.importBatch.findFirst({
    where: { electionId, status: "CONFIRMED", confirmedAt: { not: null } },
    orderBy: { confirmedAt: "desc" },
    select: { id: true },
  });
  const voterRollApproval = confirmedBatch ? await tx.approval.findFirst({
    where: { electionId, subjectType: "VOTER_ROLL", subjectId: confirmedBatch.id, decision: "APPROVED" },
    select: { id: true },
  }) : null;
  if (!voterRollApproval) throw new Error("VOTER_ROLL_NOT_APPROVED");

  const now = new Date();
  const activeKeys = await tx.electionKey.findMany({
    where: { electionId, status: "ACTIVE" },
    select: {
      id: true,
      publicKey: true,
      thresholdK: true,
      sharesN: true,
      custodians: {
        select: {
          userId: true,
          userIdRelation: {
            select: {
              status: true,
              deletedAt: true,
              affiliations: {
                where: {
                  verificationStatus: "VERIFIED",
                  verifiedAt: { not: null },
                  validFrom: { lte: now },
                  OR: [{ validUntil: null }, { validUntil: { gt: now } }],
                },
                select: { id: true },
                take: 1,
              },
            },
          },
        },
      },
    },
  });
  const readyKey = activeKeys.find((key) => {
    const activeCustodians = key.custodians.filter((custodian) =>
      custodian.userIdRelation.status === "ACTIVE" &&
      custodian.userIdRelation.deletedAt === null &&
      custodian.userIdRelation.affiliations.length > 0
    );
    return key.publicKey.length > 0 &&
      key.thresholdK >= 2 &&
      key.sharesN >= key.thresholdK &&
      key.sharesN <= key.custodians.length &&
      activeCustodians.length >= key.thresholdK;
  });
  if (!readyKey) throw new Error("ENCRYPTION_KEY_NOT_READY");

  // These privileged RLS flags are set only inside this trusted, scoped readiness
  // transaction after an authorized lifecycle operation; no voter records are returned.
  await setRlsContextOnTransaction(tx, {
    userId: actorId,
    electionIds: [electionId],
    canManageVoterRoll: true,
    canReviewNominations: true,
  });
  const eligibilityCounts = await tx.voterEligibility.groupBy({
    by: ["contestId"],
    where: { electionId, status: "ACTIVE" },
    _count: { _all: true },
  });
  const eligibleContestIds = new Set(eligibilityCounts.filter((row) => row._count._all > 0).map((row) => row.contestId));
  if (election.contests.some((contest) => !eligibleContestIds.has(contest.id))) throw new Error("VOTER_ROLL_INCOMPLETE");

  if (election.nominationOpen && election.nominationClose) {
    const nominationCounts = await tx.nomination.groupBy({
      by: ["contestId", "status"],
      where: { contestId: { in: election.contests.map((contest) => contest.id) } },
      _count: { _all: true },
    });
    for (const contest of election.contests) {
      const rows = nominationCounts.filter((row) => row.contestId === contest.id);
      if (!rows.some((row) => row.status === "APPROVED" && row._count._all > 0)) throw new Error("CANDIDATE_LIST_NOT_READY");
      if (rows.some((row) => ["SUBMITTED", "UNDER_REVIEW", "NEEDS_CORRECTION"].includes(row.status))) throw new Error("NOMINATIONS_PENDING");
    }
  }
}

function statusFor(code: string): { status: number; message: string } | null {
  const messages: Record<string, { status: number; message: string }> = {
    NOT_FOUND: { status: 404, message: "Election not found." },
    STATE_CONFLICT: { status: 409, message: "The election is not in the state required for this action." },
    APPROVAL_ALREADY_PENDING: { status: 409, message: "An opening approval request is already pending." },
    APPROVAL_NOT_FOUND: { status: 409, message: "An approved opening decision is required." },
    SEPARATION_OF_DUTIES: { status: 403, message: "The requester cannot approve their own opening request." },
    CONFIGURATION_NOT_APPROVED: { status: 409, message: "The election configuration must be approved before opening." },
    NO_CONTESTS: { status: 409, message: "At least one contest is required before opening." },
    VOTER_ROLL_NOT_APPROVED: { status: 409, message: "A confirmed voter-roll batch with an approved decision is required before opening." },
    VOTER_ROLL_PENDING: { status: 409, message: "Resolve the pending voter-roll approval before opening the election." },
    VOTER_ROLL_INCOMPLETE: { status: 409, message: "Every contest must have active eligible voters before opening." },
    ENCRYPTION_KEY_NOT_READY: { status: 409, message: "An active election encryption key with sufficient recorded custodians is required before opening." },
    CANDIDATE_LIST_NOT_READY: { status: 409, message: "Every contest must have at least one approved nomination when a nomination period is configured." },
    NOMINATIONS_PENDING: { status: 409, message: "Resolve submitted, under-review, and correction-requested nominations before opening." },
    VOTING_WINDOW_NOT_OPEN: { status: 409, message: "An election can open only during its configured voting window." },
    VOTING_WINDOW_NOT_CLOSED: { status: 409, message: "The election can be closed through this workflow only at or after its configured closing time." },
    APPROVAL_CONFLICT: { status: 409, message: "The approval request changed concurrently. Refresh and try again." },
  };
  return messages[code] ?? null;
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!hasValidMutationOrigin(request)) return NextResponse.json({ error: "Request origin rejected." }, { status: 403 });
  const auth: AuthContext | null = await getAuthContext();
  if (!auth) return NextResponse.json({ error: "Authentication is required." }, { status: 401 });
  const { id } = await context.params;
  if (!uuidPattern.test(id)) return NextResponse.json({ error: "Election not found." }, { status: 404 });

  let input: Record<string, unknown>;
  try {
    if (Number(request.headers.get("content-length") || "0") > 4096) return NextResponse.json({ error: "Request is too large." }, { status: 413 });
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    input = body as Record<string, unknown>;
  } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }

  const action = input.action as LifecycleAction;
  if (!["REQUEST_OPEN", "DECIDE_OPEN", "OPEN", "CLOSE", "START_RESULTS"].includes(String(action))) return NextResponse.json({ error: "Choose a supported lifecycle action." }, { status: 400 });
  const reason = typeof input.reason === "string" ? input.reason.trim() : "";
  if (reason.length < 5 || reason.length > 1000) return NextResponse.json({ error: "Provide a reason between 5 and 1,000 characters." }, { status: 400 });
  const permission = action === "DECIDE_OPEN" ? "election.approve" : action === "CLOSE" ? "election.close" : action === "START_RESULTS" ? "results.prepare" : "election.open";
  if (!hasPermission(auth, permission, { scopeType: "ELECTION", scopeId: id })) return NextResponse.json({ error: "You are not authorized to perform this election lifecycle action." }, { status: 403 });

  try { await enforceRateLimit("election-lifecycle:" + auth.userId, "ELECTION_LIFECYCLE", 40, 3600); }
  catch (error) {
    if (error instanceof RateLimitError) return NextResponse.json({ error: error.message }, { status: 429, headers: { "Retry-After": "3600" } });
    return NextResponse.json({ error: "Election security controls are temporarily unavailable." }, { status: 503 });
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRawUnsafe<Array<{ state: string; voting_open: Date; voting_close: Date }>>(
        "SELECT state::text AS state, voting_open, voting_close FROM election.election WHERE id = $1::uuid FOR UPDATE", id
      );
      if (!locked.length) throw new Error("NOT_FOUND");
      const state = locked[0].state;

      if (action === "REQUEST_OPEN") {
        if (state !== "SCHEDULED") throw new Error("STATE_CONFLICT");
        await checkOpeningReadiness(tx, id, auth.userId);
        const existing = await tx.approval.findFirst({
          where: { electionId: id, subjectType: "OPEN_ELECTION", subjectId: id, decision: "PENDING" },
          select: { id: true },
        });
        if (existing) throw new Error("APPROVAL_ALREADY_PENDING");
        const approval = await tx.approval.create({
          data: { electionId: id, subjectType: "OPEN_ELECTION", subjectId: id, requestedBy: auth.userId, decision: "PENDING", reason },
          select: { id: true, decision: true, createdAt: true },
        });
        await tx.$executeRawUnsafe(
          "INSERT INTO audit.audit_event (actor, action, target, outcome, correlation_ref) VALUES ($1, $2, $3, $4, $5)",
          "user:" + auth.userId, "ELECTION_OPEN_REQUEST", id, "SUCCESS", approval.id
        );
        return { electionId: id, state, approval };
      }

      if (action === "DECIDE_OPEN") {
        if (state !== "SCHEDULED") throw new Error("STATE_CONFLICT");
        const approval = await tx.approval.findFirst({
          where: { electionId: id, subjectType: "OPEN_ELECTION", subjectId: id, decision: "PENDING" },
          select: { id: true, requestedBy: true },
        });
        if (!approval) throw new Error("APPROVAL_NOT_FOUND");
        if (approval.requestedBy === auth.userId) throw new Error("SEPARATION_OF_DUTIES");
        const decision = input.decision;
        if (decision !== "APPROVED" && decision !== "RETURNED") throw new Error("INVALID_DECISION");
        const updated = await tx.approval.updateMany({
          where: { id: approval.id, decision: "PENDING" },
          data: { decision, approvedBy: auth.userId, reason, decidedAt: new Date() },
        });
        if (updated.count !== 1) throw new Error("APPROVAL_CONFLICT");
        await tx.$executeRawUnsafe(
          "INSERT INTO audit.audit_event (actor, action, target, outcome, correlation_ref) VALUES ($1, $2, $3, $4, $5)",
          "user:" + auth.userId, "ELECTION_OPEN_DECISION", id, "SUCCESS", decision
        );
        return { electionId: id, state, decision };
      }

      if (action === "START_RESULTS") {
        if (state !== "CLOSED") throw new Error("STATE_CONFLICT");
        await tx.election.update({ where: { id }, data: { state: "RESULTS_PENDING" } });
        await tx.$executeRawUnsafe(
          "INSERT INTO audit.audit_event (actor, action, target, outcome, correlation_ref) VALUES ($1, $2, $3, $4, $5)",
          "user:" + auth.userId, "RESULTS_PROCESSING_STARTED", id, "SUCCESS", reason
        );
        return { electionId: id, state: "RESULTS_PENDING" };
      }

      if (action === "OPEN") {
        if (state !== "SCHEDULED") throw new Error("STATE_CONFLICT");
        const now = new Date();
        if (locked[0].voting_open > now || locked[0].voting_close <= now) throw new Error("VOTING_WINDOW_NOT_OPEN");
        const approval = await tx.approval.findFirst({
          where: { electionId: id, subjectType: "OPEN_ELECTION", subjectId: id, decision: "APPROVED" },
          select: { id: true, requestedBy: true, approvedBy: true },
        });
        if (!approval || !approval.approvedBy || approval.requestedBy === approval.approvedBy) throw new Error("APPROVAL_NOT_FOUND");
        await checkOpeningReadiness(tx, id, auth.userId);
        const updated = await tx.election.updateMany({ where: { id, state: "SCHEDULED" }, data: { state: "OPEN" } });
        if (updated.count !== 1) throw new Error("STATE_CONFLICT");
        await tx.$executeRawUnsafe(
          "INSERT INTO audit.audit_event (actor, action, target, outcome, correlation_ref) VALUES ($1, $2, $3, $4, $5)",
          "user:" + auth.userId, "ELECTION_OPEN", id, "SUCCESS", approval.id
        );
        return { electionId: id, state: "OPEN" };
      }

      if (state !== "OPEN") throw new Error("STATE_CONFLICT");
      if (locked[0].voting_close > new Date()) throw new Error("VOTING_WINDOW_NOT_CLOSED");
      const updated = await tx.election.updateMany({ where: { id, state: "OPEN" }, data: { state: "CLOSED" } });
      if (updated.count !== 1) throw new Error("STATE_CONFLICT");
      await tx.$executeRawUnsafe(
        "INSERT INTO audit.audit_event (actor, action, target, outcome, correlation_ref) VALUES ($1, $2, $3, $4, $5)",
        "user:" + auth.userId, "ELECTION_CLOSE", id, "SUCCESS", reason
      );
      return { electionId: id, state: "CLOSED" };
    }, { isolationLevel: "Serializable", maxWait: 5000, timeout: 20000 });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "INVALID_DECISION") return NextResponse.json({ error: "Choose Approved or Returned." }, { status: 400 });
    const mapped = statusFor(code);
    if (mapped) return NextResponse.json({ error: mapped.message }, { status: mapped.status });
    const dbCode = typeof error === "object" && error !== null && "code" in error ? String((error as { code: unknown }).code) : "";
    if (dbCode === "P2034" || (error instanceof Error && /Invalid UEMS election state transition|An election can open only during its approved voting window/i.test(error.message))) {
      return NextResponse.json({ error: "The lifecycle action conflicts with a current database rule. Refresh and verify the election state and schedule." }, { status: 409 });
    }
    return NextResponse.json({ error: "The election lifecycle action could not be completed." }, { status: 500 });
  }
}
