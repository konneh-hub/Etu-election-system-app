import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthContext } from "@/lib/auth/session";
import { hasGlobalPermission, hasPermission } from "@/lib/auth/authorization";
import { hasValidMutationOrigin } from "@/lib/auth/csrf";
import { enforceRateLimit, RateLimitError } from "@/lib/auth/rate-limit";
import { ElectionInputError, parseElectionDraft, validRequestSize } from "@/lib/elections/validation";

export const runtime = "nodejs";

export async function GET() {
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: "Authentication is required." }, { status: 401 });
  const globalRead = ["election.monitor", "election.configure", "election.create"].some((permission) => hasGlobalPermission(auth, permission));
  const scopedIds = [...new Set(auth.roles.filter((role) =>
    role.scopeType === "ELECTION" && role.scopeId &&
    role.permissions.some((permission) => ["election.monitor", "election.configure", "election.approve"].includes(permission))
  ).map((role) => role.scopeId as string))];
  if (!globalRead && scopedIds.length === 0) return NextResponse.json({ error: "You are not authorized to view election records." }, { status: 403 });

  const elections = await prisma.election.findMany({
    where: globalRead ? {} : { id: { in: scopedIds } },
    orderBy: [{ votingOpen: "asc" }, { createdAt: "desc" }],
    take: 100,
    select: {
      id: true, title: true, description: true, type: true, timezone: true, state: true,
      nominationOpen: true, nominationClose: true, votingOpen: true, votingClose: true,
      configVersion: true, createdAt: true, updatedAt: true,
      contests: { orderBy: { displayOrder: "asc" }, select: { id: true, position: true, maxSelections: true, countingMethod: true, ballotInstructions: true, displayOrder: true } },
    },
  });
  return NextResponse.json({ elections });
}

export async function POST(request: Request) {
  if (!hasValidMutationOrigin(request)) return NextResponse.json({ error: "Request origin rejected." }, { status: 403 });
  if (!validRequestSize(request)) return NextResponse.json({ error: "Request is too large." }, { status: 413 });
  let auth;
  try {
    auth = await (async () => {
      const current = await getAuthContext();
      if (!current) throw Object.assign(new Error("Authentication is required."), { status: 401 });
      if (!hasPermission(current, "election.create")) throw Object.assign(new Error("You are not authorized to create elections."), { status: 403 });
      return current;
    })();
  } catch (error) {
    const status = error instanceof Error && "status" in error ? Number((error as Error & { status: number }).status) : 500;
    return NextResponse.json({ error: status === 401 ? "Authentication is required." : status === 403 ? "You are not authorized to create elections." : "Unable to authorize this action." }, { status });
  }
  try { await enforceRateLimit(`election-create:${auth.userId}`, "ELECTION_CREATE", 20, 3600); }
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

  try {
    const election = await prisma.$transaction(async (tx) => {
      const created = await tx.election.create({
        data: {
          title: input.title, description: input.description, type: input.type, timezone: input.timezone,
          state: "DRAFT", nominationOpen: input.nominationOpen, nominationClose: input.nominationClose,
          votingOpen: input.votingOpen, votingClose: input.votingClose, createdBy: auth.userId,
          contests: { create: input.contests.map((contest) => ({ ...contest, countingMethod: "FIRST_PAST_THE_POST" })) },
          configuration: { create: { settings: { eligibilityScope: input.eligibilityScope }, version: 1, status: "DRAFT", updatedBy: auth.userId } },
        },
        select: { id: true, title: true, state: true, configVersion: true, createdAt: true },
      });
      await tx.configHistory.create({
        data: {
          electionId: created.id, configVersion: 1, changedBy: auth.userId,
          changeReason: "Initial election draft created",
          settingsSnapshot: {
            title: input.title, description: input.description, type: input.type, timezone: input.timezone,
            nominationOpen: input.nominationOpen?.toISOString() ?? null, nominationClose: input.nominationClose?.toISOString() ?? null,
            votingOpen: input.votingOpen.toISOString(), votingClose: input.votingClose.toISOString(),
            eligibilityScope: input.eligibilityScope,
            contests: input.contests.map((contest) => ({ ...contest, countingMethod: "FIRST_PAST_THE_POST" })),
          },
        },
      });
      await tx.$executeRaw`INSERT INTO audit.audit_event (actor, action, target, outcome, correlation_ref)
        VALUES (${`user:${auth.userId}`}, 'ELECTION_DRAFT_CREATE', ${created.id}, 'SUCCESS', ${created.configVersion.toString()})`;
      return created;
    }, { isolationLevel: "Serializable", maxWait: 5000, timeout: 15000 });
    return NextResponse.json({ election }, { status: 201 });
  } catch (error) {
    const code = typeof error === "object" && error !== null && "code" in error ? String((error as { code: unknown }).code) : "";
    if (code === "P2002" || code === "P2034" || (error instanceof Error && /check constraint|invalid UEMS election state/i.test(error.message))) {
      return NextResponse.json({ error: "The draft conflicts with current database rules. Review the configuration and try again." }, { status: 409 });
    }
    return NextResponse.json({ error: "The election draft could not be saved." }, { status: 500 });
  }
}
