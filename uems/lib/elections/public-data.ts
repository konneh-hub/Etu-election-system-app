import "server-only";
import { connection } from "next/server";
import { getPrisma } from "@/lib/db/client";

const publicElectionStatuses = ["ANNOUNCED", "IN_PROGRESS", "COMPLETED", "ARCHIVED"] as const;

export async function getPublicElections() {
  await connection();

  return getPrisma().election.findMany({
    where: { status: { in: [...publicElectionStatuses] } },
    orderBy: [{ votingOpensAt: "desc" }, { createdAt: "desc" }],
    select: {
      slug: true,
      name: true,
      description: true,
      category: true,
      academicYear: true,
      term: true,
      status: true,
      nominationOpensAt: true,
      nominationClosesAt: true,
      campaignOpensAt: true,
      campaignClosesAt: true,
      votingOpensAt: true,
      votingClosesAt: true,
      positions: {
        orderBy: { displayOrder: "asc" },
        select: { name: true, description: true },
      },
    },
  });
}

export async function getPublicElection(slug: string) {
  await connection();

  return getPrisma().election.findFirst({
    where: { slug, status: { in: [...publicElectionStatuses] } },
    select: {
      id: true,
      slug: true,
      name: true,
      description: true,
      category: true,
      academicYear: true,
      term: true,
      status: true,
      nominationOpensAt: true,
      nominationClosesAt: true,
      campaignOpensAt: true,
      campaignClosesAt: true,
      silentPeriodStartsAt: true,
      votingOpensAt: true,
      votingClosesAt: true,
      complaintsCloseAt: true,
      positions: {
        orderBy: { displayOrder: "asc" },
        select: { name: true, description: true },
      },
    },
  });
}

export async function getPublishedResults() {
  await connection();

  const versions = await getPrisma().resultVersion.findMany({
    where: {
      status: "PUBLISHED",
      election: { status: { in: ["COMPLETED", "ARCHIVED"] } },
    },
    orderBy: { publishedAt: "desc" },
    take: 200,
    select: {
      id: true,
      version: true,
      publishedAt: true,
      election: {
        select: {
          slug: true,
          name: true,
          academicYear: true,
          category: true,
        },
      },
      tallies: {
        select: {
          validVoteCount: true,
          abstentionCount: true,
          turnoutCount: true,
          turnoutDenominator: true,
          percentage: true,
          isWinner: true,
          position: { select: { name: true, displayOrder: true } },
          nomination: {
            select: { candidate: { select: { displayName: true } } },
          },
        },
      },
    },
  });

  const latestByElection = new Map<string, (typeof versions)[number]>();
  for (const version of versions) {
    if (!latestByElection.has(version.election.slug)) {
      latestByElection.set(version.election.slug, version);
    }
  }

  return [...latestByElection.values()];
}
