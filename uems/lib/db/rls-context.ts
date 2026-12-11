import "server-only";

import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

export type RlsContext = {
  userId: string;
  contestId?: string;
  electionIds?: string[];
  canManageVoterRoll?: boolean;
  canReviewNominations?: boolean;
  canSubmitNomination?: boolean;
  canManageComplaints?: boolean;
  globalComplaintAccess?: boolean;
  globalElectionReview?: boolean;
};

/**
 * Run row-protected queries in one PostgreSQL transaction with transaction-local
 * identity and authorized scope. Never use session-level SET on a pooled connection.
 *
 * Callers must derive permission flags and scope IDs from server-side AuthContext,
 * never from request payloads. This context supplements RBAC and domain validation.
 */
export async function setRlsContextOnTransaction(tx: Prisma.TransactionClient, context: RlsContext): Promise<void> {
  await tx.$queryRaw`SELECT set_config('uems.user_id', ${context.userId}, true)`;
  await tx.$queryRaw`SELECT set_config('uems.contest_id', ${context.contestId ?? ""}, true)`;
  await tx.$queryRaw`SELECT set_config('uems.election_ids', ${context.electionIds?.join(",") ?? ""}, true)`;
  await tx.$queryRaw`SELECT set_config('uems.can_manage_voter_roll', ${context.canManageVoterRoll ? "true" : "false"}, true)`;
  await tx.$queryRaw`SELECT set_config('uems.can_review_nominations', ${context.canReviewNominations ? "true" : "false"}, true)`;
  await tx.$queryRaw`SELECT set_config('uems.can_submit_nomination', ${context.canSubmitNomination ? "true" : "false"}, true)`;
  await tx.$queryRaw`SELECT set_config('uems.can_manage_complaints', ${context.canManageComplaints ? "true" : "false"}, true)`;
  await tx.$queryRaw`SELECT set_config('uems.global_complaint_access', ${context.globalComplaintAccess ? "true" : "false"}, true)`;
  await tx.$queryRaw`SELECT set_config('uems.global_election_review', ${context.globalElectionReview ? "true" : "false"}, true)`;
}

export async function withRlsContext<T>(
  context: RlsContext,
  work: (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  return prisma.$transaction(async (tx) => {
    await setRlsContextOnTransaction(tx, context);
    return work(tx);
  }, { maxWait: 5_000, timeout: 10_000 });
}
