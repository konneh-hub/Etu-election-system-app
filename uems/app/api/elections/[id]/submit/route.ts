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
  try { await enforceRateLimit(`election-submit:${auth.userId}`, "ELECTION_SUBMIT", 30, 3600); }
  catch (error) {
    if (error instanceof RateLimitError) return NextResponse.json({ error: error.message }, { status: 429, headers: { "Retry-After": "3600" } });
    return NextResponse.json({ error: "Election security controls are temporarily unavailable." }, { status: 503 });
  }

  const election = await prisma.election.findUnique({ where: { id }, select: { id: true, state: true } });
  if (!election) return NextResponse.json({ error: "Election not found." }, { status: 404 });
  if (!hasPermission(auth, "election.configure", { scopeType: "ELECTION", scopeId: id })) {
    return NextResponse.json({ error: "You are not authorized to submit this election for approval." }, { status: 403 });
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ id: string; state: string }>>`SELECT id, state::text AS state FROM election.election WHERE id = ${id}::uuid FOR UPDATE`;
      if (!locked.length || locked[0].state !== "DRAFT") throw new Error("STATE_CONFLICT");
      const draft = await tx.election.findUnique({
        where: { id },
        include: { contests: true, configuration: true },
      });
      if (!draft || draft.contests.length === 0 || !draft.configuration || draft.configuration.status !== "DRAFT") throw new Error("CONFIGURATION_INCOMPLETE");
      const settings = draft.configuration.settings;
      const eligibilityScope = typeof settings === "object" && settings !== null && "eligibilityScope" in settings ? (settings as { eligibilityScope?: unknown }).eligibilityScope : null;
      if (typeof eligibilityScope !== "object" || eligibilityScope === null || Array.isArray(eligibilityScope) || !Object.values(eligibilityScope).some((value) => Array.isArray(value) && value.length > 0)) throw new Error("ELIGIBILITY_SCOPE_REQUIRED");
      const now = new Date();
      if (draft.votingOpen <= now || draft.votingClose <= draft.votingOpen) throw new Error("INVALID_VOTING_WINDOW");
      if ((draft.nominationOpen === null) !== (draft.nominationClose === null) ||
          (draft.nominationOpen && draft.nominationClose && (draft.nominationClose <= draft.nominationOpen || draft.nominationClose > draft.votingOpen))) throw new Error("INVALID_NOMINATION_WINDOW");
      const existingApproval = await tx.approval.findFirst({
        where: { electionId: id, subjectType: "ELECTION_CONFIG", subjectId: id, decision: "PENDING" },
        select: { id: true },
      });
      if (existingApproval) throw new Error("APPROVAL_ALREADY_PENDING");
      const changed = await tx.election.updateMany({ where: { id, state: "DRAFT" }, data: { state: "PENDING_APPROVAL" } });
      if (changed.count !== 1) throw new Error("STATE_CONFLICT");
      const approval = await tx.approval.create({
        data: { electionId: id, subjectType: "ELECTION_CONFIG", subjectId: id, requestedBy: auth.userId, decision: "PENDING" },
        select: { id: true, decision: true, createdAt: true },
      });
      await tx.$executeRaw`INSERT INTO audit.audit_event (actor, action, target, outcome, correlation_ref)
        VALUES (${`user:${auth.userId}`}, 'ELECTION_SUBMIT_FOR_APPROVAL', ${id}, 'SUCCESS', ${approval.id})`;
      return { state: "PENDING_APPROVAL", approval };
    }, { isolationLevel: "Serializable", maxWait: 5000, timeout: 15000 });
    return NextResponse.json({ ok: true, electionId: id, ...result });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    const messages: Record<string, string> = {
      STATE_CONFLICT: "Only a draft election can be submitted for approval.",
      CONFIGURATION_INCOMPLETE: "Add at least one contest and a draft configuration before submitting.",
      ELIGIBILITY_SCOPE_REQUIRED: "Define the election eligibility scope before submitting for approval.",
      INVALID_VOTING_WINDOW: "The voting window must be valid and begin in the future.",
      INVALID_NOMINATION_WINDOW: "The nomination window must be complete and close no later than voting opens.",
      APPROVAL_ALREADY_PENDING: "An election approval request is already pending.",
    };
    if (messages[code]) return NextResponse.json({ error: messages[code] }, { status: 409 });
    return NextResponse.json({ error: "The election could not be submitted for approval." }, { status: 500 });
  }
}
