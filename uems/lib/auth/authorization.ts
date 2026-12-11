import "server-only";

import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getAuthContext, type AuthContext } from "@/lib/auth/session";
import { withRlsContext } from "@/lib/db/rls-context";

export class AuthorizationError extends Error {
  constructor(message = "You are not authorized to perform this action.") {
    super(message);
    this.name = "AuthorizationError";
  }
}

export function hasPermission(
  auth: AuthContext,
  permissionCode: string,
  scope?: { scopeType: "ELECTION" | "FACULTY" | "CONTEST"; scopeId: string },
): boolean {
  return auth.roles.some((role) => {
    if (!role.permissions.includes(permissionCode)) return false;
    if (role.scopeType === "GLOBAL") return true;
    if (!scope) return false;
    return role.scopeType === scope.scopeType && role.scopeId === scope.scopeId;
  });
}

export async function requirePermission(
  permissionCode: string,
  scope?: { scopeType: "ELECTION" | "FACULTY" | "CONTEST"; scopeId: string },
): Promise<AuthContext> {
  const auth = await getAuthContext();
  if (!auth) throw new AuthorizationError("Authentication is required.");

  // Sensitive participation permissions require current domain eligibility in
  // addition to a role grant. A role assignment alone is never proof of eligibility.
  if (permissionCode === "ballot.cast") {
    if (!scope || scope.scopeType !== "CONTEST") throw new AuthorizationError("Voting requires a specific contest scope.");
    const now = new Date();
    const contest = await prisma.contest.findUnique({
      where: { id: scope.scopeId },
      select: { id: true, electionId: true },
    });
    const election = contest ? await prisma.election.findFirst({
      where: { id: contest.electionId, state: "OPEN", votingOpen: { lte: now }, votingClose: { gt: now } },
      select: { id: true },
    }) : null;
    const affiliation = await prisma.institutionAffiliation.findFirst({
      where: { userId: auth.userId, verificationStatus: "VERIFIED", verifiedAt: { not: null }, validFrom: { lte: now }, OR: [{ validUntil: null }, { validUntil: { gt: now } }] },
      select: { id: true },
    });
    const eligibility = contest ? await withRlsContext({ userId: auth.userId, contestId: contest.id }, (tx) => tx.voterEligibility.findFirst({
      where: { electionId: contest.electionId, contestId: contest.id, voterRef: auth.userId, status: "ACTIVE" },
      select: { id: true },
    })) : null;
    if (!contest || !election || !affiliation || !eligibility) {
      throw new AuthorizationError("Current verified university affiliation and active voter eligibility are required for this contest.");
    }
  }

  if (permissionCode === "nomination.submit") {
    if (!scope || scope.scopeType !== "CONTEST") throw new AuthorizationError("Nomination submission requires a specific contest scope.");
    const now = new Date();
    const contest = await prisma.contest.findUnique({ where: { id: scope.scopeId }, select: { id: true, electionId: true } });
    const election = contest ? await prisma.election.findFirst({
      where: { id: contest.electionId, nominationOpen: { lte: now }, nominationClose: { gt: now }, state: { notIn: ["CANCELLED", "ARCHIVED"] } },
      select: { id: true },
    }) : null;
    const qualification = contest ? await withRlsContext({ userId: auth.userId }, (tx) => tx.candidatureQualification.findFirst({
      where: { candidateUserId: auth.userId, electionId: contest.electionId, contestId: contest.id, qualificationStatus: "QUALIFIED", OR: [{ validUntil: null }, { validUntil: { gt: now } }] },
      select: { id: true },
    })) : null;
    if (!contest || !election || !qualification) {
      throw new AuthorizationError("A current candidature qualification and an open nomination period are required.");
    }
  }

  if (auth.roles.some((role) => role.permissions.includes(permissionCode) && role.scopeType === "GLOBAL")) return auth;
  if (scope && hasPermission(auth, permissionCode, scope)) return auth;

  // An election-scoped assignment also authorizes an action on its contests, but
  // a contest-scoped assignment never expands to its parent election or siblings.
  if (scope?.scopeType === "CONTEST") {
    const contest = await prisma.contest.findUnique({
      where: { id: scope.scopeId },
      select: { electionId: true },
    });
    if (contest && auth.roles.some((role) =>
      role.permissions.includes(permissionCode) &&
      role.scopeType === "ELECTION" &&
      role.scopeId === contest.electionId
    )) return auth;
  }
  throw new AuthorizationError();
}

export async function requireSignedInPage(): Promise<AuthContext> {
  const auth = await getAuthContext();
  if (!auth) redirect("/sign-in");
  return auth;
}

export function hasGlobalPermission(auth: AuthContext, permissionCode: string): boolean {
  return auth.roles.some((role) => role.scopeType === "GLOBAL" && role.permissions.includes(permissionCode));
}
