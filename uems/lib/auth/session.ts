import "server-only";

import { cookies } from "next/headers";
import { prisma } from "@/lib/prisma";
import { hashOpaqueToken, newOpaqueToken } from "@/lib/auth/password";

export const SESSION_COOKIE = "uems_session";
export const IDLE_SESSION_MS = 30 * 60 * 1000;
export const ABSOLUTE_SESSION_MS = 12 * 60 * 60 * 1000;

export type ActiveRole = {
  code: string;
  name: string;
  scopeType: "GLOBAL" | "ELECTION" | "FACULTY" | "CONTEST";
  scopeId: string | null;
  permissions: string[];
};

export type AuthContext = {
  userId: string;
  email: string;
  fullName: string;
  roles: ActiveRole[];
  sessionId: string;
};

export async function createSession(userId: string): Promise<{ token: string; absoluteExpiresAt: Date }> {
  const token = newOpaqueToken();
  const now = new Date();
  const absoluteExpiresAt = new Date(now.getTime() + ABSOLUTE_SESSION_MS);
  await prisma.$transaction(async (tx) => {
    const activeUser = await tx.userAccount.findFirst({
      where: { id: userId, status: "ACTIVE", deletedAt: null },
      select: { id: true },
    });
    if (!activeUser) throw new Error("Account is no longer active.");
    await tx.session.create({
      data: {
        userId,
        tokenHash: hashOpaqueToken(token),
        createdAt: now,
        lastActivityAt: now,
        expiresAt: new Date(Math.min(now.getTime() + IDLE_SESSION_MS, absoluteExpiresAt.getTime())),
        absoluteExpiresAt,
      },
    });
  });
  return { token, absoluteExpiresAt };
}

export async function setSessionCookie(token: string, absoluteExpiresAt: Date): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: absoluteExpiresAt,
    maxAge: Math.max(0, Math.floor((absoluteExpiresAt.getTime() - Date.now()) / 1000)),
  });
}

export async function clearSessionCookie(): Promise<void> {
  const store = await cookies();
  store.set(SESSION_COOKIE, "", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: new Date(0),
    maxAge: 0,
  });
}

export async function revokeCurrentSession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    await prisma.session.updateMany({
      where: { tokenHash: hashOpaqueToken(token), revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }
  await clearSessionCookie();
}

export async function getAuthContext(): Promise<AuthContext | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token || !/^[A-Za-z0-9_-]{40,60}$/.test(token)) return null;

  const now = new Date();
  const session = await prisma.session.findUnique({
    where: { tokenHash: hashOpaqueToken(token) },
    include: {
      userIdRelation: {
        include: {
          roleAssignments: {
            where: {
              revokedAt: null,
              validFrom: { lte: now },
              OR: [{ validUntil: null }, { validUntil: { gt: now } }],
            },
            include: {
              roleIdRelation: {
                include: {
                  rolePermissions: {
                    include: { permissionIdRelation: true },
                  },
                },
              },
            },
          },
        },
      },
    },
  });

  if (!session) return null;
  const user = session.userIdRelation;
  if (
    session.revokedAt ||
    session.expiresAt <= now ||
    session.absoluteExpiresAt <= now ||
    user.status !== "ACTIVE" ||
    user.deletedAt
  ) {
    await prisma.session.updateMany({
      where: { id: session.id, revokedAt: null },
      data: { revokedAt: now },
    });
    return null;
  }

  const nextIdleExpiry = new Date(Math.min(now.getTime() + IDLE_SESSION_MS, session.absoluteExpiresAt.getTime()));
  const renewed = await prisma.session.updateMany({
    where: {
      id: session.id,
      revokedAt: null,
      expiresAt: { gt: now },
      absoluteExpiresAt: { gt: now },
    },
    data: { lastActivityAt: now, expiresAt: nextIdleExpiry },
  });
  if (renewed.count !== 1) return null;

  const roles: ActiveRole[] = user.roleAssignments.map((assignment) => ({
    code: assignment.roleIdRelation.code,
    name: assignment.roleIdRelation.name,
    scopeType: assignment.scopeType,
    scopeId: assignment.scopeId,
    permissions: assignment.roleIdRelation.rolePermissions.map((item) => item.permissionIdRelation.code),
  }));

  return {
    userId: user.id,
    email: user.email,
    fullName: user.fullName,
    roles,
    sessionId: session.id,
  };
}
