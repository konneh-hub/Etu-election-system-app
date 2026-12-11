import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { getPrisma } from "@/lib/db/client";
import { createOpaqueToken, digestToken } from "./crypto";
import {
  hasPermission,
  type AccessScope,
  type AuthenticatedUser,
  type UserPermission,
} from "./access";

export { hasPermission } from "./access";
export type { AccessScope, AuthenticatedUser, UserPermission } from "./access";

const COOKIE_NAME = "uems_session";
const ABSOLUTE_SESSION_MS = 12 * 60 * 60 * 1000;
const IDLE_SESSION_MS = 30 * 60 * 1000;
const SESSION_TOUCH_INTERVAL_MS = 5 * 60 * 1000;

export async function createSession(userId: string) {
  const token = createOpaqueToken();
  const expiresAt = new Date(Date.now() + ABSOLUTE_SESSION_MS);
  const prisma = getPrisma();

  await prisma.userSession.create({
    data: { userId, tokenDigest: digestToken(token), expiresAt },
  });

  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function revokeCurrentSession() {
  const cookieStore = await cookies();
  const token = cookieStore.get(COOKIE_NAME)?.value;

  if (token) {
    const prisma = getPrisma();
    await prisma.userSession.updateMany({
      where: { tokenDigest: digestToken(token), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  cookieStore.delete(COOKIE_NAME);
}

export const getCurrentUser = cache(async (): Promise<AuthenticatedUser | null> => {
  const token = (await cookies()).get(COOKIE_NAME)?.value;
  if (!token) {
    return null;
  }

  const prisma = getPrisma();
  const now = new Date();
  const session = await prisma.userSession.findFirst({
    where: {
      tokenDigest: digestToken(token),
      revokedAt: null,
      expiresAt: { gt: now },
    },
    include: {
      user: {
        select: {
          id: true,
          email: true,
          username: true,
          status: true,
          approvedAt: true,
          emailVerifiedAt: true,
          lockedUntil: true,
          studentProfile: { select: { firstName: true, lastName: true, otherNames: true } },
          staffProfile: { select: { firstName: true, lastName: true, otherNames: true } },
          roles: {
            where: { revokedAt: null },
            include: {
              role: {
                include: {
                  permissions: { include: { permission: { select: { key: true } } } },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!session) {
    return null;
  }

  const idleDeadline = now.getTime() - IDLE_SESSION_MS;
  if (session.lastSeenAt.getTime() <= idleDeadline) {
    await prisma.userSession.updateMany({
      where: { id: session.id, revokedAt: null },
      data: { revokedAt: now },
    });
    return null;
  }

  if (
    session.user.status !== "ACTIVE" ||
    !session.user.approvedAt ||
    !session.user.emailVerifiedAt ||
    (session.user.lockedUntil && session.user.lockedUntil > now)
  ) {
    await prisma.userSession.updateMany({
      where: { id: session.id, revokedAt: null },
      data: { revokedAt: now },
    });
    return null;
  }

  if (session.lastSeenAt.getTime() < now.getTime() - SESSION_TOUCH_INTERVAL_MS) {
    await prisma.userSession.updateMany({
      where: { id: session.id, revokedAt: null, lastSeenAt: { lt: now } },
      data: { lastSeenAt: now },
    });
  }

  const profile = session.user.studentProfile ?? session.user.staffProfile;
  const nameParts = [profile?.firstName, profile?.otherNames, profile?.lastName].filter(Boolean);
  const permissions: UserPermission[] = session.user.roles.flatMap((assignment) =>
    assignment.role.permissions.map(({ permission }) => ({
      key: permission.key,
      electionId: assignment.electionId,
      facultyId: assignment.facultyId,
      departmentId: assignment.departmentId,
    })),
  );

  return {
    id: session.user.id,
    email: session.user.email,
    username: session.user.username,
    status: session.user.status,
    displayName: nameParts.join(" ") || session.user.username || session.user.email,
    roles: session.user.roles.map(({ role }) => role.name),
    permissions,
  };
});

export async function requireCurrentUser(nextPath = "/dashboard") {
  const user = await getCurrentUser();
  if (!user) {
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }
  return user;
}

export async function requirePermission(
  permissionKey: string,
  scope: AccessScope = {},
  nextPath = "/dashboard",
) {
  const user = await requireCurrentUser(nextPath);
  if (!hasPermission(user, permissionKey, scope)) {
    notFound();
  }
  return user;
}
