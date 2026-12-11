import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

export const runtime = "nodejs";

// Only certified, published result versions for elections explicitly marked PUBLISHED
// are exposed. Draft, validated, approved-but-unpublished, and superseded versions
// are intentionally excluded from this public endpoint.
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const rawLimit = params.get("limit");
  const limit = rawLimit === null ? 50 : Number(rawLimit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
    return NextResponse.json({ error: "Limit must be a whole number from 1 to 100." }, { status: 400 });
  }
  const cursor = params.get("cursor");
  if (cursor && !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(cursor)) {
    return NextResponse.json({ error: "Invalid result cursor." }, { status: 400 });
  }
  try {
    const rows = await prisma.resultVersion.findMany({
      where: {
        status: "PUBLISHED",
        publishedAt: { not: null },
        contestIdRelation: { electionIdRelation: { state: "PUBLISHED" } },
      },
      orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      select: {
        id: true, version: true, totals: true, countingMethod: true, ballotsCounted: true, publishedAt: true,
        contestIdRelation: { select: { id: true, position: true, displayOrder: true, electionIdRelation: { select: { id: true, title: true, type: true, timezone: true, votingClose: true, state: true } } } },
      },
    });
    const hasMore = rows.length > limit;
    const page = rows.slice(0, limit);
    return NextResponse.json({
      results: page.map((row) => ({
        id: row.id, version: row.version, totals: row.totals, countingMethod: row.countingMethod,
        ballotsCounted: row.ballotsCounted, publishedAt: row.publishedAt,
        contest: { id: row.contestIdRelation.id, position: row.contestIdRelation.position, displayOrder: row.contestIdRelation.displayOrder },
        election: row.contestIdRelation.electionIdRelation,
      })),
      nextCursor: hasMore ? page[page.length - 1]?.id ?? null : null,
    }, { headers: { "Cache-Control": "public, max-age=30, stale-while-revalidate=60", "X-Content-Type-Options": "nosniff" } });
  } catch {
    return NextResponse.json({ error: "Published results are temporarily unavailable." }, { status: 503 });
  }
}
