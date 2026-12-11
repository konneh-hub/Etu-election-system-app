import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthContext } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/authorization";
import { setRlsContextOnTransaction } from "@/lib/db/rls-context";

export const runtime = "nodejs";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const statuses = ["DRAFT", "SUBMITTED", "UNDER_REVIEW", "NEEDS_CORRECTION", "APPROVED", "REJECTED", "WITHDRAWN"] as const;

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: "Authentication is required." }, { status: 401 });
  const { id: electionId } = await context.params;
  if (!uuidPattern.test(electionId)) return NextResponse.json({ error: "Election not found." }, { status: 404 });
  if (!hasPermission(auth, "nomination.review", { scopeType: "ELECTION", scopeId: electionId })) return NextResponse.json({ error: "You are not authorized to review nominations for this election." }, { status: 403 });

  const status = new URL(request.url).searchParams.get("status");
  if (status && !statuses.includes(status as typeof statuses[number])) return NextResponse.json({ error: "Unsupported nomination status filter." }, { status: 400 });
  const nominations = await prisma.$transaction(async (tx) => {
    await setRlsContextOnTransaction(tx, { userId: auth.userId, electionIds: [electionId], canReviewNominations: true });
    return tx.nomination.findMany({
      where: { contestIdRelation: { electionId }, ...(status ? { status: status as typeof statuses[number] } : {}) },
      orderBy: [{ submittedAt: "asc" }, { createdAt: "asc" }],
      take: 200,
      select: {
        id: true, contestId: true, applicantRef: true, status: true, manifesto: true, photoRef: true, submittedAt: true, createdAt: true, updatedAt: true,
        applicantRefRelation: { select: { fullName: true } },
        contestIdRelation: { select: { position: true } },
        history: { orderBy: { at: "asc" }, select: { fromStatus: true, toStatus: true, reason: true, reviewerId: true, at: true } },
      },
    });
  });
  return NextResponse.json({ nominations });
}
