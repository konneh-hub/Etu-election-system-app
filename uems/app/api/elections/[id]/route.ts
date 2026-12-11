import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthContext, type AuthContext } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/authorization";
import { hasValidMutationOrigin } from "@/lib/auth/csrf";
import { enforceRateLimit, RateLimitError } from "@/lib/auth/rate-limit";
import { ElectionInputError, parseElectionDraft, validRequestSize } from "@/lib/elections/validation";

export const runtime = "nodejs";

const electionIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function canRead(auth: AuthContext, id: string) {
  return ["election.monitor", "election.configure", "election.approve", "election.open", "election.close", "voter_roll.manage", "nomination.review", "results.prepare", "results.approve", "results.publish", "reports.read"]
    .some((permission) => hasPermission(auth, permission, { scopeType: "ELECTION", scopeId: id }));
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: "Authentication is required." }, { status: 401 });
  const { id } = await context.params;
  if (!electionIdPattern.test(id)) return NextResponse.json({ error: "Election not found." }, { status: 404 });
  if (!canRead(auth, id)) return NextResponse.json({ error: "You are not authorized to view this election." }, { status: 403 });

  const election = await prisma.election.findUnique({
    where: { id },
    select: {
      id: true, title: true, description: true, type: true, timezone: true, state: true,
      nominationOpen: true, nominationClose: true, votingOpen: true, votingClose: true,
      configVersion: true, createdBy: true, createdAt: true, updatedAt: true,
      contests: { orderBy: { displayOrder: "asc" }, select: { id: true, position: true, maxSelections: true, countingMethod: true, ballotInstructions: true, displayOrder: true } },
      configuration: { select: { settings: true, version: true, status: true, updatedBy: true, approvedBy: true, activatedAt: true } },
      approvals: { where: { subjectId: id }, orderBy: { createdAt: "desc" }, take: 10, select: { id: true, subjectType: true, decision: true, reason: true, requestedBy: true, approvedBy: true, createdAt: true, decidedAt: true } },
      configHistory: { orderBy: { configVersion: "desc" }, take: 20, select: { configVersion: true, settingsSnapshot: true, changedBy: true, approvedBy: true, changeReason: true, createdAt: true } },
    },
  });
  if (!election) return NextResponse.json({ error: "Election not found." }, { status: 404 });
  return NextResponse.json({ election });
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!hasValidMutationOrigin(request)) return NextResponse.json({ error: "Request origin rejected." }, { status: 403 });
  if (!validRequestSize(request)) return NextResponse.json({ error: "Request is too large." }, { status: 413 });
  const auth: AuthContext | null = await getAuthContext();
  if (!auth) return NextResponse.json({ error: "Authentication is required." }, { status: 401 });
  const { id } = await context.params;
  if (!electionIdPattern.test(id)) return NextResponse.json({ error: "Election not found." }, { status: 404 });
  if (!hasPermission(auth, "election.configure", { scopeType: "ELECTION", scopeId: id })) return NextResponse.json({ error: "You are not authorized to configure this election." }, { status: 403 });

  try { await enforceRateLimit(`election-config-update:${auth.userId}`, "ELECTION_CONFIG_UPDATE", 60, 3600); }
  catch (error) {
    if (error instanceof RateLimitError) return NextResponse.json({ error: error.message }, { status: 429, headers: { "Retry-After": "3600" } });
    return NextResponse.json({ error: "Election security controls are temporarily unavailable." }, { status: 503 });
  }

  let raw: unknown;
  try { raw = await request.json(); } catch { return NextResponse.json({ error: "Invalid JSON request." }, { status: 400 }); }
  let input;
  try { input = parseElectionDraft(raw); }
  catch (error) {
    if (error instanceof ElectionInputError) return NextResponse.json({ error: error.message }, { status: 400 });
    return NextResponse.json({ error: "Election configuration is invalid." }, { status: 400 });
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || !Array.isArray((raw as Record<string, unknown>).contests)) return NextResponse.json({ error: "Provide the complete contest list when updating an election draft." }, { status: 400 });
  const rawContests = (raw as { contests: unknown[] }).contests;
  const requestedIds = rawContests.map((contest) => contest && typeof contest === "object" && !Array.isArray(contest) && typeof (contest as Record<string, unknown>).id === "string" ? (contest as Record<string, unknown>).id as string : null);
  if (requestedIds.some((contestId) => contestId !== null && !electionIdPattern.test(contestId))) return NextResponse.json({ error: "A contest identifier is invalid." }, { status: 400 });
  if (new Set(requestedIds.filter(Boolean)).size !== requestedIds.filter(Boolean).length) return NextResponse.json({ error: "A contest cannot appear more than once." }, { status: 400 });

  try {
    const updated = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRaw<Array<{ state: string; config_version: number }>>`SELECT state::text AS state, config_version FROM election.election WHERE id = ${id}::uuid FOR UPDATE`;
      if (!locked.length) throw new Error("NOT_FOUND");
      if (locked[0].state !== "DRAFT") throw new Error("DRAFT_ONLY");
      const current = await tx.election.findUnique({ where: { id }, include: { contests: true, configuration: true } });
      if (!current || !current.configuration || current.configuration.status !== "DRAFT") throw new Error("CONFIGURATION_LOCKED");
      const existingIds = new Set(current.contests.map((contest) => contest.id));
      if (current.contests.some((contest) => !requestedIds.includes(contest.id))) throw new Error("CONTEST_REMOVAL_NOT_SUPPORTED");
      if (requestedIds.some((contestId) => contestId !== null && !existingIds.has(contestId))) throw new Error("CONTEST_SCOPE_INVALID");
      const nextVersion = current.configVersion + 1;
      await tx.election.update({
        where: { id },
        data: {
          title: input.title, description: input.description, type: input.type, timezone: input.timezone,
          nominationOpen: input.nominationOpen, nominationClose: input.nominationClose,
          votingOpen: input.votingOpen, votingClose: input.votingClose, configVersion: nextVersion,
        },
      });
      for (let index = 0; index < input.contests.length; index++) {
        const contest = input.contests[index];
        const contestId = requestedIds[index];
        if (contestId) {
          await tx.contest.update({
            where: { id: contestId },
            data: { position: contest.position, maxSelections: contest.maxSelections, ballotInstructions: contest.ballotInstructions, displayOrder: contest.displayOrder },
          });
        } else {
          await tx.contest.create({ data: { electionId: id, ...contest, countingMethod: "FIRST_PAST_THE_POST" } });
        }
      }
      await tx.electionConfig.update({
        where: { electionId: id },
        data: { settings: { eligibilityScope: input.eligibilityScope }, version: nextVersion, status: "DRAFT", updatedBy: auth.userId, approvedBy: null, activatedAt: null },
      });
      await tx.configHistory.create({
        data: {
          electionId: id, configVersion: nextVersion, changedBy: auth.userId,
          changeReason: "Election draft configuration updated",
          settingsSnapshot: {
            title: input.title, description: input.description, type: input.type, timezone: input.timezone,
            nominationOpen: input.nominationOpen?.toISOString() ?? null, nominationClose: input.nominationClose?.toISOString() ?? null,
            votingOpen: input.votingOpen.toISOString(), votingClose: input.votingClose.toISOString(),
            eligibilityScope: input.eligibilityScope,
            contests: input.contests.map((contest, index) => ({ ...contest, id: requestedIds[index], countingMethod: "FIRST_PAST_THE_POST" })),
          },
        },
      });
      await tx.$executeRaw`INSERT INTO audit.audit_event (actor, action, target, outcome, correlation_ref)
        VALUES (${`user:${auth.userId}`}, 'ELECTION_DRAFT_UPDATE', ${id}, 'SUCCESS', ${String(nextVersion)})`;
      return { id, state: "DRAFT", configVersion: nextVersion };
    }, { isolationLevel: "Serializable", maxWait: 5000, timeout: 15000 });
    return NextResponse.json({ ok: true, election: updated });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    const messages: Record<string, { status: number; message: string }> = {
      NOT_FOUND: { status: 404, message: "Election not found." },
      DRAFT_ONLY: { status: 409, message: "Only draft elections can be edited. Return the election through the approval workflow before making changes." },
      CONFIGURATION_LOCKED: { status: 409, message: "The election configuration is not editable in its current state." },
      CONTEST_REMOVAL_NOT_SUPPORTED: { status: 409, message: "Existing contests cannot be removed by this operation. Submit the complete existing contest list and add or update contests." },
      CONTEST_SCOPE_INVALID: { status: 400, message: "A contest identifier does not belong to this election." },
    };
    if (messages[code]) return NextResponse.json({ error: messages[code].message }, { status: messages[code].status });
    const dbCode = typeof error === "object" && error !== null && "code" in error ? String((error as { code: unknown }).code) : "";
    if (dbCode === "P2002" || dbCode === "P2034" || (error instanceof Error && /constraint|locked after open/i.test(error.message))) return NextResponse.json({ error: "The configuration conflicts with an existing record or database rule." }, { status: 409 });
    return NextResponse.json({ error: "The election draft could not be updated." }, { status: 500 });
  }
}
