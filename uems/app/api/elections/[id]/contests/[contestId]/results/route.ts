import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthContext } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/authorization";

export const runtime = "nodejs";

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function canReadResults(auth: NonNullable<Awaited<ReturnType<typeof getAuthContext>>>, electionId: string, contestId: string) {
  const permissions = ["results.prepare", "results.approve", "results.publish"];
  return permissions.some((permission) =>
    hasPermission(auth, permission, { scopeType: "ELECTION", scopeId: electionId }) ||
    hasPermission(auth, permission, { scopeType: "CONTEST", scopeId: contestId })
  );
}

export async function GET(request: Request, context: { params: Promise<{ id: string; contestId: string }> }) {
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: "Authentication is required." }, { status: 401 });

  const { id: electionId, contestId } = await context.params;
  if (![electionId, contestId].every((value) => uuidPattern.test(value))) {
    return NextResponse.json({ error: "Election or contest not found." }, { status: 404 });
  }
  if (!canReadResults(auth, electionId, contestId)) {
    return NextResponse.json({ error: "You are not authorized to review result versions in this contest." }, { status: 403 });
  }

  const params = new URL(request.url).searchParams;
  const rawLimit = params.get("limit");
  const limit = rawLimit === null ? 25 : Number(rawLimit);
  const cursor = params.get("cursor");
  if (!Number.isInteger(limit) || limit < 1 || limit > 50) {
    return NextResponse.json({ error: "Limit must be a whole number from 1 to 50." }, { status: 400 });
  }
  if (cursor && !uuidPattern.test(cursor)) {
    return NextResponse.json({ error: "Invalid result cursor." }, { status: 400 });
  }

  try {
    const rows = await prisma.resultVersion.findMany({
      where: {
        contestId,
        contestIdRelation: { electionIdRelation: { id: electionId } },
      },
      orderBy: [{ version: "desc" }, { id: "desc" }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: {
        id: true,
        version: true,
        totals: true,
        countingMethod: true,
        status: true,
        approvedBy: true,
        publishedAt: true,
        ballotsCounted: true,
        createdAt: true,
      },
    });
    const hasMore = rows.length > limit;
    const page = rows.slice(0, limit);
    return NextResponse.json({
      results: page.map((row) => ({
        id: row.id,
        version: row.version,
        totals: row.totals,
        countingMethod: row.countingMethod,
        status: row.status,
        approved: row.approvedBy !== null,
        publishedAt: row.publishedAt,
        ballotsCounted: row.ballotsCounted,
        createdAt: row.createdAt,
      })),
      nextCursor: hasMore ? page[page.length - 1]?.id ?? null : null,
    }, {
      headers: {
        "Cache-Control": "private, no-store",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return NextResponse.json({ error: "Result versions are temporarily unavailable." }, { status: 503 });
  }
}
