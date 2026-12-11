import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthContext } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/authorization";
import { hasValidMutationOrigin } from "@/lib/auth/csrf";
import { enforceRateLimit, RateLimitError } from "@/lib/auth/rate-limit";

export const runtime = "nodejs";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
type Action = "REQUEST_APPROVAL" | "DECIDE_APPROVAL" | "PUBLISH_RESULT";

function hasScopedPermission(auth: NonNullable<Awaited<ReturnType<typeof getAuthContext>>>, permission: string, electionId: string, contestId: string) {
  return hasPermission(auth, permission, { scopeType: "ELECTION", scopeId: electionId }) ||
    hasPermission(auth, permission, { scopeType: "CONTEST", scopeId: contestId });
}

function failure(code: string) {
  const errors: Record<string, { status: number; message: string }> = {
    NOT_FOUND: { status: 404, message: "Election, contest, or result version not found." },
    STATE_CONFLICT: { status: 409, message: "The election is not in the state required for this action." },
    RESULT_NOT_VALIDATED: { status: 409, message: "Only a validated result version can be submitted for approval." },
    APPROVAL_PENDING: { status: 409, message: "A result approval request is already pending." },
    APPROVAL_NOT_FOUND: { status: 409, message: "A pending result approval request was not found." },
    SEPARATION_OF_DUTIES: { status: 403, message: "The person who requested approval cannot decide that request." },
    RESULT_NOT_APPROVED: { status: 409, message: "Only an approved result version can be published." },
    APPROVAL_CONFLICT: { status: 409, message: "The result approval changed concurrently. Refresh and try again." },
    RESULTS_INCOMPLETE: { status: 409, message: "Every contest must have an approved result before the election can be approved." },
  };
  return errors[code] ?? null;
}

export async function POST(request: Request, context: { params: Promise<{ id: string; contestId: string; resultId: string }> }) {
  if (!hasValidMutationOrigin(request)) return NextResponse.json({ error: "Request origin rejected." }, { status: 403 });
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: "Authentication is required." }, { status: 401 });

  const { id: electionId, contestId, resultId } = await context.params;
  if (![electionId, contestId, resultId].every((value) => uuidPattern.test(value))) {
    return NextResponse.json({ error: "Election, contest, or result version not found." }, { status: 404 });
  }

  let body: Record<string, unknown>;
  try {
    const length = Number(request.headers.get("content-length") || "0");
    if (length > 4096) return NextResponse.json({ error: "Request is too large." }, { status: 413 });
    const parsed: unknown = await request.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("invalid");
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const action = body.action as Action;
  if (!["REQUEST_APPROVAL", "DECIDE_APPROVAL", "PUBLISH_RESULT"].includes(String(action))) {
    return NextResponse.json({ error: "Choose a supported results workflow action." }, { status: 400 });
  }
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (reason.length < 5 || reason.length > 1000) {
    return NextResponse.json({ error: "Provide a reason between 5 and 1,000 characters." }, { status: 400 });
  }

  const permission = action === "REQUEST_APPROVAL"
    ? "results.prepare"
    : action === "DECIDE_APPROVAL"
      ? "results.approve"
      : "results.publish";
  if (!hasScopedPermission(auth, permission, electionId, contestId)) {
    return NextResponse.json({ error: "You are not authorized to perform this results workflow action." }, { status: 403 });
  }

  try {
    await enforceRateLimit("results-workflow:" + auth.userId, "RESULTS_WORKFLOW", 30, 3600);
  } catch (error) {
    if (error instanceof RateLimitError) return NextResponse.json({ error: error.message }, { status: 429, headers: { "Retry-After": "3600" } });
    return NextResponse.json({ error: "Results security controls are temporarily unavailable." }, { status: 503 });
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRawUnsafe<Array<{ state: string }>>(
        "SELECT state::text AS state FROM election.election WHERE id = $1::uuid FOR UPDATE",
        electionId,
      );
      if (!locked.length) throw new Error("NOT_FOUND");
      const state = locked[0].state;
      const contest = await tx.contest.findFirst({
        where: { id: contestId, electionId },
        select: { id: true },
      });
      if (!contest) throw new Error("NOT_FOUND");

      const version = await tx.resultVersion.findFirst({
        where: { id: resultId, contestId },
        select: { id: true, status: true, approvedBy: true, publishedAt: true, version: true },
      });
      if (!version) throw new Error("NOT_FOUND");

      if (action === "REQUEST_APPROVAL") {
        if (state !== "RESULTS_PENDING" && state !== "APPROVED" && state !== "PUBLISHED") throw new Error("STATE_CONFLICT");
        if (version.status !== "VALIDATED") throw new Error("RESULT_NOT_VALIDATED");
        const pending = await tx.approval.findFirst({
          where: { electionId, subjectType: "RESULTS", subjectId: resultId, decision: "PENDING" },
          select: { id: true },
        });
        if (pending) throw new Error("APPROVAL_PENDING");
        const approval = await tx.approval.create({
          data: { electionId, subjectType: "RESULTS", subjectId: resultId, requestedBy: auth.userId, decision: "PENDING", reason },
          select: { id: true, decision: true, createdAt: true },
        });
        await tx.$executeRawUnsafe(
          "INSERT INTO audit.audit_event (actor, action, target, outcome, correlation_ref) VALUES ($1, $2, $3, $4, $5)",
          "user:" + auth.userId, "RESULT_APPROVAL_REQUESTED", resultId, "SUCCESS", approval.id,
        );
        return { electionId, contestId, resultId, approval };
      }

      if (action === "DECIDE_APPROVAL") {
        if (state !== "RESULTS_PENDING" && state !== "APPROVED" && state !== "PUBLISHED") throw new Error("STATE_CONFLICT");
        const approval = await tx.approval.findFirst({
          where: { electionId, subjectType: "RESULTS", subjectId: resultId, decision: "PENDING" },
          select: { id: true, requestedBy: true },
        });
        if (!approval) throw new Error("APPROVAL_NOT_FOUND");
        if (approval.requestedBy === auth.userId) throw new Error("SEPARATION_OF_DUTIES");
        const decision = body.decision;
        if (decision !== "APPROVED" && decision !== "RETURNED") throw new Error("INVALID_DECISION");
        const changed = await tx.approval.updateMany({
          where: { id: approval.id, decision: "PENDING" },
          data: { decision, approvedBy: auth.userId, reason, decidedAt: new Date() },
        });
        if (changed.count !== 1) throw new Error("APPROVAL_CONFLICT");

        if (decision === "APPROVED") {
          await tx.resultVersion.update({
            where: { id: resultId },
            data: { status: "APPROVED", approvedBy: auth.userId },
          });
        }

        const contests = await tx.contest.findMany({ where: { electionId }, select: { id: true } });
        const contestIds = contests.map((item) => item.id);
        const latestVersions = contestIds.length ? await tx.resultVersion.groupBy({
          by: ["contestId"],
          where: { contestId: { in: contestIds } },
          _max: { version: true },
        }) : [];
        const latestRows = latestVersions.length ? await tx.resultVersion.findMany({
          where: { OR: latestVersions.map((row) => ({ contestId: row.contestId, version: row._max.version ?? -1 })) },
          select: { contestId: true, status: true },
        }) : [];
        const everyLatestResultApproved = contests.length > 0 &&
          latestRows.length === contests.length &&
          latestRows.every((row) => row.status === "APPROVED" || row.status === "PUBLISHED");
        if (decision === "APPROVED" && everyLatestResultApproved && state === "RESULTS_PENDING") {
          await tx.election.update({ where: { id: electionId }, data: { state: "APPROVED" } });
        }

        await tx.$executeRawUnsafe(
          "INSERT INTO audit.audit_event (actor, action, target, outcome, correlation_ref) VALUES ($1, $2, $3, $4, $5)",
          "user:" + auth.userId, "RESULT_APPROVAL_DECISION", resultId, "SUCCESS", decision,
        );
        return { electionId, contestId, resultId, decision };
      }

      if (state !== "APPROVED" && state !== "PUBLISHED") throw new Error("STATE_CONFLICT");
      if (version.status !== "APPROVED") throw new Error("RESULT_NOT_APPROVED");
      const publishedAt = new Date();
      await tx.resultVersion.update({
        where: { id: resultId },
        data: { status: "PUBLISHED", publishedAt },
      });
      await tx.resultVersion.updateMany({
        where: { contestId, id: { not: resultId }, status: "PUBLISHED" },
        data: { status: "SUPERSEDED" },
      });

      const contests = await tx.contest.findMany({ where: { electionId }, select: { id: true } });
      const contestIds = contests.map((item) => item.id);
      const latestVersions = contestIds.length ? await tx.resultVersion.groupBy({
        by: ["contestId"],
        where: { contestId: { in: contestIds } },
        _max: { version: true },
      }) : [];
      const latestRows = latestVersions.length ? await tx.resultVersion.findMany({
        where: { OR: latestVersions.map((row) => ({ contestId: row.contestId, version: row._max.version ?? -1 })) },
        select: { contestId: true, status: true, publishedAt: true },
      }) : [];
      const everyLatestResultPublished = contests.length > 0 &&
        latestRows.length === contests.length &&
        latestRows.every((row) => row.status === "PUBLISHED" && row.publishedAt !== null);
      let electionState = state;
      if (everyLatestResultPublished && state === "APPROVED") {
        await tx.election.update({ where: { id: electionId }, data: { state: "PUBLISHED" } });
        electionState = "PUBLISHED";
      }

      await tx.$executeRawUnsafe(
        "INSERT INTO audit.audit_event (actor, action, target, outcome, correlation_ref) VALUES ($1, $2, $3, $4, $5)",
        "user:" + auth.userId, "RESULT_PUBLISHED", resultId, "SUCCESS", reason,
      );
      return { electionId, contestId, resultId, publishedAt, electionState };
    }, { isolationLevel: "Serializable", maxWait: 5000, timeout: 20000 });

    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    if (code === "INVALID_DECISION") return NextResponse.json({ error: "Choose Approved or Returned." }, { status: 400 });
    if (code === "APPROVAL_CONFLICT") return NextResponse.json({ error: failure(code)?.message }, { status: 409 });
    const mapped = failure(code);
    if (mapped) return NextResponse.json({ error: mapped.message }, { status: mapped.status });
    const dbCode = typeof error === "object" && error !== null && "code" in error ? String((error as { code: unknown }).code) : "";
    if (dbCode === "P2034" || (error instanceof Error && /Invalid UEMS election state transition/i.test(error.message))) {
      return NextResponse.json({ error: "The results workflow conflicts with a concurrent change or database rule. Refresh and try again." }, { status: 409 });
    }
    return NextResponse.json({ error: "The results workflow action could not be completed." }, { status: 500 });
  }
}
