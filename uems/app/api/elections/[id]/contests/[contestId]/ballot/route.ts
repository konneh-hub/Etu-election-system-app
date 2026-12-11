import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, AuthorizationError } from "@/lib/auth/authorization";
import { setRlsContextOnTransaction } from "@/lib/db/rls-context";

export const runtime = "nodejs";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function surnameKey(fullName: string) {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  return parts.length ? parts[parts.length - 1].toLocaleLowerCase("en") : fullName.toLocaleLowerCase("en");
}

export async function GET(_request: Request, context: { params: Promise<{ id: string; contestId: string }> }) {
  const { id: electionId, contestId } = await context.params;
  if (![electionId, contestId].every((value) => uuidPattern.test(value))) return NextResponse.json({ error: "Contest not found." }, { status: 404 });

  let auth;
  try { auth = await requirePermission("ballot.cast", { scopeType: "CONTEST", scopeId: contestId }); }
  catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message.includes("Authentication") ? 401 : 403 });
    return NextResponse.json({ error: "Unable to authorize ballot access." }, { status: 500 });
  }

  try {
    const ballot = await prisma.$transaction(async (tx) => {
      await setRlsContextOnTransaction(tx, { userId: auth.userId, contestId });
      const contest = await tx.contest.findFirst({
        where: { id: contestId, electionId, electionIdRelation: { state: "OPEN", votingOpen: { lte: new Date() }, votingClose: { gt: new Date() } } },
        select: {
          id: true, position: true, maxSelections: true, ballotInstructions: true,
          electionIdRelation: { select: { id: true, title: true, timezone: true, votingClose: true } },
        },
      });
      if (!contest) throw new Error("BALLOT_NOT_OPEN");
      const rows = await tx.$queryRawUnsafe<Array<{ already_voted: boolean }>>("SELECT voting.has_participated($1::uuid) AS already_voted", contestId);
      const alreadyVoted = Boolean(rows[0]?.already_voted);
      if (alreadyVoted) {
        return {
          election: { id: contest.electionIdRelation.id, title: contest.electionIdRelation.title, timezone: contest.electionIdRelation.timezone, votingClose: contest.electionIdRelation.votingClose },
          contest: { id: contest.id, position: contest.position, maxSelections: contest.maxSelections, ballotInstructions: contest.ballotInstructions },
          alreadyVoted: true,
          candidates: [],
        };
      }
      const approved = await tx.nomination.findMany({
        where: { contestId, status: "APPROVED" },
        select: { applicantRefRelation: { select: { fullName: true } }, manifesto: true },
        take: 500,
      });
      const candidates = approved
        .map((nomination) => ({ fullName: nomination.applicantRefRelation.fullName, manifesto: nomination.manifesto }))
        .sort((a, b) => surnameKey(a.fullName).localeCompare(surnameKey(b.fullName), "en") || a.fullName.localeCompare(b.fullName, "en"));
      return {
        election: { id: contest.electionIdRelation.id, title: contest.electionIdRelation.title, timezone: contest.electionIdRelation.timezone, votingClose: contest.electionIdRelation.votingClose },
        contest: { id: contest.id, position: contest.position, maxSelections: contest.maxSelections, ballotInstructions: contest.ballotInstructions },
        alreadyVoted: false,
        candidates,
      };
    }, { maxWait: 5000, timeout: 15000 });
    return NextResponse.json({ ballot });
  } catch (error) {
    if (error instanceof Error && error.message === "BALLOT_NOT_OPEN") return NextResponse.json({ error: "This contest is not currently open for voting." }, { status: 409 });
    return NextResponse.json({ error: "The ballot could not be prepared." }, { status: 500 });
  }
}
