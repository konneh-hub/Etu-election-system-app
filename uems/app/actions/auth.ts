"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { getPrisma } from "@/lib/db/client";
import {
  createOpaqueToken,
  digestToken,
  hashPassword,
  isValidPassword,
  normalizeEmail,
  normalizeInstitutionalId,
  normalizeLoginIdentifier,
  verifyPassword,
} from "@/lib/auth/crypto";
import {
  isEmailDeliveryConfigured,
  sendPasswordResetEmail,
  sendVerificationEmail,
} from "@/lib/auth/email";
import {
  createSession,
  requirePermission,
  requireCurrentUser,
  revokeCurrentSession,
} from "@/lib/auth/session";

export type AuthActionState = { message: string; success?: boolean } | undefined;

const failedLoginWindowMs = 15 * 60 * 1000;
const failedLoginLimit = 8;
const sourceLoginLimit = 40;
const verificationLifetimeMs = 24 * 60 * 60 * 1000;
const passwordResetLifetimeMs = 30 * 60 * 1000;
const accountEmailActionLimit = 5;
const dummyPasswordHash = "$2b$12$mY59m98IWv9zjMySKJ0lGOr6PsjD60fCyEhPTwK5Qpiq7DyGgALdy";

function formString(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value : "";
}

function safeNextPath(value: string) {
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return "/dashboard";
  }
  return value;
}

function isUniqueConstraintError(error: unknown): error is { code: "P2002" } {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "P2002"
  );
}

async function requestSourceHash() {
  const requestHeaders = await headers();
  const forwarded = requestHeaders.get("x-forwarded-for")?.split(",")[0]?.trim();
  const source = forwarded || requestHeaders.get("x-real-ip")?.trim();
  return source ? digestToken(source) : null;
}

async function allowAccountEmailAction(action: "verification" | "password-reset", email: string) {
  const prisma = getPrisma();
  const identifierHash = digestToken(`account-action:${action}:${email}`);
  const windowStart = new Date(Date.now() - failedLoginWindowMs);

  return prisma.$transaction(async (transaction) => {
    await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${identifierHash}, 0))`;
    const recentAttempts = await transaction.loginAttempt.count({
      where: {
        identifierHash,
        succeeded: false,
        attemptedAt: { gte: windowStart },
      },
    });
    if (recentAttempts >= accountEmailActionLimit) {
      return false;
    }

    await transaction.loginAttempt.create({
      data: { identifierHash, sourceHash: null, succeeded: false },
    });
    return true;
  });
}

export async function registerAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const category = formString(formData, "category");
  const institutionalId = normalizeInstitutionalId(formString(formData, "institutionalId"));
  const email = normalizeEmail(formString(formData, "email"));
  const password = formString(formData, "password");
  const confirmPassword = formString(formData, "confirmPassword");

  if (
    (category !== "STUDENT" && category !== "STAFF") ||
    institutionalId.length < 2 ||
    institutionalId.length > 64 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    email.length > 320 ||
    !isValidPassword(password) ||
    password !== confirmPassword
  ) {
    return {
      message:
        "Check the account type, institutional ID, email, and password requirements, then try again.",
    };
  }

  if (!isEmailDeliveryConfigured()) {
    return {
      message: "Account email delivery is not configured. Contact the elections office to enable registration.",
    };
  }

  const prisma = getPrisma();
  const rosterRecord = await prisma.institutionalRosterEntry.findFirst({
    where: {
      category,
      institutionalId: { equals: institutionalId, mode: "insensitive" },
      email: { equals: email, mode: "insensitive" },
      isActive: true,
      userId: null,
    },
    select: { id: true },
  });
  if (!rosterRecord) {
    return {
      message: "These account details cannot be registered. Check them or contact the elections office.",
    };
  }

  const token = createOpaqueToken();
  const passwordHash = await hashPassword(password);
  let createdAccount: { id: string; email: string } | null;

  try {
    createdAccount = await prisma.$transaction(async (transaction) => {
      const roster = await transaction.institutionalRosterEntry.findFirst({
        where: {
          id: rosterRecord.id,
          category,
          institutionalId: { equals: institutionalId, mode: "insensitive" },
          email: { equals: email, mode: "insensitive" },
          isActive: true,
          userId: null,
        },
      });

      if (!roster) {
        return null;
      }

      const user = await transaction.user.create({
        data: {
          email,
          passwordHash,
          status: "PENDING",
          approvedAt: new Date(),
          roles: { create: { role: { connect: { key: category } } } },
          ...(category === "STUDENT"
            ? {
                studentProfile: {
                  create: {
                    studentId: roster.institutionalId,
                    firstName: roster.firstName,
                    lastName: roster.lastName,
                    otherNames: roster.otherNames,
                    phoneNumber: roster.phoneNumber,
                    facultyId: roster.facultyId,
                    departmentId: roster.departmentId,
                    program: roster.program,
                    yearOfStudy: roster.yearOfStudy,
                    academicStanding: roster.academicStanding,
                    institutionalStatus: roster.institutionalStatus,
                  },
                },
              }
            : {
                staffProfile: {
                  create: {
                    staffId: roster.institutionalId,
                    firstName: roster.firstName,
                    lastName: roster.lastName,
                    otherNames: roster.otherNames,
                    phoneNumber: roster.phoneNumber,
                    facultyId: roster.facultyId,
                    departmentId: roster.departmentId,
                    jobTitle: null,
                    institutionalStatus: roster.institutionalStatus,
                  },
                },
              }),
        },
        select: { id: true, email: true },
      });

      const claimedRosterEntry = await transaction.institutionalRosterEntry.updateMany({
        where: { id: roster.id, userId: null, isActive: true },
        data: { userId: user.id },
      });
      if (claimedRosterEntry.count !== 1) {
        throw new Error("The institutional roster entry was already claimed.");
      }

      await transaction.emailVerificationToken.create({
        data: {
          userId: user.id,
          tokenDigest: digestToken(token),
          expiresAt: new Date(Date.now() + verificationLifetimeMs),
        },
      });
      await transaction.auditEvent.create({
        data: {
          actorId: user.id,
          serviceName: "uems-web",
          action: "account.registered",
          targetType: "USER_ACCOUNT",
          targetId: user.id,
          outcome: "PENDING_EMAIL_VERIFICATION",
          metadata: { category },
        },
      });

      return user;
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return { message: "These account details cannot be registered. Check them or contact the elections office." };
    }
    throw error;
  }

  if (!createdAccount) {
    return {
      message: "These account details cannot be registered. Check them or contact the elections office.",
    };
  }

  try {
    await sendVerificationEmail(createdAccount.email, token);
  } catch (error) {
    console.error(
      "Verification email delivery failed.",
      error instanceof Error ? error.name : "UnknownError",
    );
    return {
      message:
        "Your roster-matched account was created, but the verification email could not be delivered. Use the resend-verification option or contact the elections office.",
    };
  }

  return {
    success: true,
    message: "A verification link was sent to your institutional email. Verify it before signing in.",
  };
}

export async function loginAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const identifier = normalizeLoginIdentifier(formString(formData, "identifier"));
  const password = formString(formData, "password");
  const nextPath = safeNextPath(formString(formData, "next"));
  if (!identifier || !password || identifier.length > 320 || password.length > 128) {
    return { message: "The sign-in details are invalid or the account is not active." };
  }

  const prisma = getPrisma();
  const identifierHash = digestToken(identifier);
  const sourceHash = await requestSourceHash();
  const windowStart = new Date(Date.now() - failedLoginWindowMs);
  const candidates = await prisma.user.findMany({
    where: {
      OR: [
        { email: { equals: identifier, mode: "insensitive" } },
        { username: { equals: identifier, mode: "insensitive" } },
        {
          studentProfile: {
            is: {
              studentId: {
                equals: normalizeInstitutionalId(identifier),
                mode: "insensitive",
              },
            },
          },
        },
      ],
    },
    take: 2,
    select: {
      id: true,
      email: true,
      passwordHash: true,
      status: true,
      approvedAt: true,
      emailVerifiedAt: true,
      lockedUntil: true,
    },
  });
  const user = candidates.length === 1 ? candidates[0] : null;
  const rateLimitAttemptId = await prisma.$transaction(async (transaction) => {
    const lockKeys = [...new Set([identifierHash, ...(sourceHash ? [sourceHash] : [])])].sort();
    for (const lockKey of lockKeys) {
      await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended(${lockKey}, 0))`;
    }

    const [identifierFailures, sourceFailures] = await Promise.all([
      transaction.loginAttempt.count({
        where: { identifierHash, succeeded: false, attemptedAt: { gte: windowStart } },
      }),
      sourceHash
        ? transaction.loginAttempt.count({
            where: { sourceHash, succeeded: false, attemptedAt: { gte: windowStart } },
          })
        : Promise.resolve(0),
    ]);

    if (identifierFailures >= failedLoginLimit || sourceFailures >= sourceLoginLimit) {
      return null;
    }

    const attempt = await transaction.loginAttempt.create({
      data: {
        userId: user?.id,
        identifierHash,
        sourceHash,
        succeeded: false,
      },
      select: { id: true },
    });
    return attempt.id;
  });

  if (!rateLimitAttemptId) {
    return { message: "The sign-in details are invalid or the account is not active." };
  }

  const userRecentFailures = user
    ? await prisma.loginAttempt.count({
        where: {
          userId: user.id,
          succeeded: false,
          attemptedAt: { gte: windowStart },
        },
      })
    : 0;
  const passwordMatches = await verifyPassword(password, user?.passwordHash ?? dummyPasswordHash);
  const now = new Date();
  const isLocked = Boolean(user?.lockedUntil && user.lockedUntil > now);
  const maySignIn = Boolean(
    user &&
      passwordMatches &&
      user.status === "ACTIVE" &&
      user.approvedAt &&
      user.emailVerifiedAt &&
      !isLocked,
  );

  await prisma.$transaction(async (transaction) => {
    await transaction.loginAttempt.update({
      where: { id: rateLimitAttemptId },
      data: { succeeded: maySignIn },
    });

    if (maySignIn && user) {
      await transaction.userSession.updateMany({
        where: { userId: user.id, revokedAt: null },
        data: { revokedAt: now },
      });
      await transaction.user.update({
        where: { id: user.id },
        data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: now },
      });
      await transaction.auditEvent.create({
        data: {
          actorId: user.id,
          serviceName: "uems-web",
          action: "auth.login",
          targetType: "USER_ACCOUNT",
          targetId: user.id,
          outcome: "SUCCEEDED",
        },
      });
    } else if (user && !isLocked) {
      const lockAccount = userRecentFailures >= 5;
      await transaction.user.update({
        where: { id: user.id },
        data: {
          failedLoginCount: userRecentFailures,
          ...(lockAccount ? { lockedUntil: new Date(Date.now() + failedLoginWindowMs) } : {}),
        },
      });
      if (lockAccount) {
        await transaction.userSession.updateMany({
          where: { userId: user.id, revokedAt: null },
          data: { revokedAt: now },
        });
      }
    }
  });

  if (!maySignIn || !user) {
    return { message: "The sign-in details are invalid or the account is not active." };
  }

  await createSession(user.id);
  redirect(nextPath);
}

export async function logoutAction() {
  await revokeCurrentSession();
  redirect("/");
}

export async function resendVerificationAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const email = normalizeEmail(formString(formData, "email"));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 320) {
    return { message: "Enter the email address used for your account." };
  }
  if (!isEmailDeliveryConfigured()) {
    return { message: "Account email delivery is not configured. Contact the elections office." };
  }
  if (!(await allowAccountEmailAction("verification", email))) {
    return {
      success: true,
      message: "If the account needs verification, a new link will be sent to its email address.",
    };
  }

  const prisma = getPrisma();
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, status: true, emailVerifiedAt: true },
  });
  const genericResponse = {
    success: true,
    message: "If the account needs verification, a new link will be sent to its email address.",
  };
  if (!user || user.status !== "PENDING" || user.emailVerifiedAt) {
    return genericResponse;
  }

  const token = createOpaqueToken();
  await prisma.$transaction(async (transaction) => {
    await transaction.emailVerificationToken.updateMany({
      where: { userId: user.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    await transaction.emailVerificationToken.create({
      data: {
        userId: user.id,
        tokenDigest: digestToken(token),
        expiresAt: new Date(Date.now() + verificationLifetimeMs),
      },
    });
  });

  try {
    await sendVerificationEmail(user.email, token);
  } catch (error) {
    console.error(
      "Verification email resend failed.",
      error instanceof Error ? error.name : "UnknownError",
    );
    return { message: "The verification email could not be delivered. Try again later or contact the elections office." };
  }
  return genericResponse;
}

export async function verifyEmailAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const token = formString(formData, "token");
  if (!/^[A-Za-z0-9_-]{40,50}$/.test(token)) {
    return { message: "This verification link is invalid or has expired." };
  }

  const prisma = getPrisma();
  const now = new Date();
  const verified = await prisma.$transaction(async (transaction) => {
    const record = await transaction.emailVerificationToken.findUnique({
      where: { tokenDigest: digestToken(token) },
      include: { user: { select: { id: true, status: true, approvedAt: true } } },
    });
    if (
      !record ||
      record.consumedAt ||
      record.expiresAt <= now ||
      (record.user.status !== "PENDING" && record.user.status !== "ACTIVE")
    ) {
      return false;
    }

    const consumed = await transaction.emailVerificationToken.updateMany({
      where: { id: record.id, consumedAt: null, expiresAt: { gt: now } },
      data: { consumedAt: now },
    });
    if (consumed.count !== 1) {
      return false;
    }

    await transaction.user.update({
      where: { id: record.user.id },
      data: {
        emailVerifiedAt: now,
        ...(record.user.status === "PENDING" && record.user.approvedAt
          ? { status: "ACTIVE" }
          : {}),
      },
    });
    await transaction.emailVerificationToken.updateMany({
      where: { userId: record.user.id, consumedAt: null },
      data: { consumedAt: now },
    });
    await transaction.auditEvent.create({
      data: {
        actorId: record.user.id,
        serviceName: "uems-web",
        action: "account.email-verified",
        targetType: "USER_ACCOUNT",
        targetId: record.user.id,
        outcome: "SUCCEEDED",
      },
    });
    return true;
  });

  if (!verified) {
    return { message: "This verification link is invalid or has expired." };
  }

  return {
    success: true,
    message: "Your email is verified. If your account is active, you can now sign in.",
  };
}

export async function requestPasswordResetAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const email = normalizeEmail(formString(formData, "email"));
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 320) {
    return { message: "Enter a valid email address." };
  }
  if (!isEmailDeliveryConfigured()) {
    return { message: "Account email delivery is not configured. Contact the elections office." };
  }
  if (!(await allowAccountEmailAction("password-reset", email))) {
    return {
      success: true,
      message: "If an active account matches that email, a password-reset link will be sent.",
    };
  }

  const prisma = getPrisma();
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, status: true, emailVerifiedAt: true, approvedAt: true },
  });
  const genericResponse = {
    success: true,
    message: "If an active account matches that email, a password-reset link will be sent.",
  };
  if (
    !user ||
    user.status !== "ACTIVE" ||
    !user.approvedAt ||
    !user.emailVerifiedAt
  ) {
    return genericResponse;
  }

  const recentRequests = await prisma.passwordResetToken.count({
    where: { userId: user.id, createdAt: { gte: new Date(Date.now() - failedLoginWindowMs) } },
  });
  if (recentRequests >= 3) {
    return genericResponse;
  }

  const token = createOpaqueToken();
  await prisma.$transaction(async (transaction) => {
    await transaction.passwordResetToken.updateMany({
      where: { userId: user.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    await transaction.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenDigest: digestToken(token),
        expiresAt: new Date(Date.now() + passwordResetLifetimeMs),
      },
    });
  });

  try {
    await sendPasswordResetEmail(user.email, token);
  } catch (error) {
    console.error(
      "Password reset email delivery failed.",
      error instanceof Error ? error.name : "UnknownError",
    );
    return { message: "The recovery email could not be delivered. Try again later or contact the elections office." };
  }
  return genericResponse;
}

export async function resetPasswordAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const token = formString(formData, "token");
  const password = formString(formData, "password");
  const confirmPassword = formString(formData, "confirmPassword");

  if (
    !/^[A-Za-z0-9_-]{40,50}$/.test(token) ||
    !isValidPassword(password) ||
    password !== confirmPassword
  ) {
    return { message: "Check the password requirements and make sure both entries match." };
  }

  const passwordHash = await hashPassword(password);
  const prisma = getPrisma();
  const now = new Date();
  const updated = await prisma.$transaction(async (transaction) => {
    const record = await transaction.passwordResetToken.findUnique({
      where: { tokenDigest: digestToken(token) },
      include: {
        user: { select: { id: true, status: true, approvedAt: true, emailVerifiedAt: true } },
      },
    });
    if (
      !record ||
      record.consumedAt ||
      record.expiresAt <= now ||
      record.user.status !== "ACTIVE" ||
      !record.user.approvedAt ||
      !record.user.emailVerifiedAt
    ) {
      return false;
    }

    const consumed = await transaction.passwordResetToken.updateMany({
      where: { id: record.id, consumedAt: null, expiresAt: { gt: now } },
      data: { consumedAt: now },
    });
    if (consumed.count !== 1) {
      return false;
    }

    await transaction.user.update({
      where: { id: record.user.id },
      data: { passwordHash, failedLoginCount: 0, lockedUntil: null },
    });
    await transaction.userSession.updateMany({
      where: { userId: record.user.id, revokedAt: null },
      data: { revokedAt: now },
    });
    await transaction.passwordResetToken.updateMany({
      where: { userId: record.user.id, consumedAt: null },
      data: { consumedAt: now },
    });
    await transaction.auditEvent.create({
      data: {
        actorId: record.user.id,
        serviceName: "uems-web",
        action: "account.password-reset",
        targetType: "USER_ACCOUNT",
        targetId: record.user.id,
        outcome: "SUCCEEDED",
      },
    });
    return true;
  });

  if (!updated) {
    return { message: "This reset link is invalid or has expired. Request a new one." };
  }

  return { success: true, message: "Your password was updated. Sign in with your new password." };
}

export async function changePasswordAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const user = await requireCurrentUser("/change-password");
  const currentPassword = formString(formData, "currentPassword");
  const password = formString(formData, "password");
  const confirmPassword = formString(formData, "confirmPassword");

  if (!isValidPassword(password) || password !== confirmPassword || password === currentPassword) {
    return { message: "Choose a new password that meets the requirements and confirm it." };
  }

  const prisma = getPrisma();
  const account = await prisma.user.findUnique({
    where: { id: user.id },
    select: { passwordHash: true },
  });
  if (!account || !(await verifyPassword(currentPassword, account.passwordHash))) {
    return { message: "Your current password is incorrect." };
  }

  const now = new Date();
  await prisma.$transaction(async (transaction) => {
    await transaction.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(password), failedLoginCount: 0, lockedUntil: null },
    });
    await transaction.userSession.updateMany({
      where: { userId: user.id, revokedAt: null },
      data: { revokedAt: now },
    });
    await transaction.auditEvent.create({
      data: {
        actorId: user.id,
        serviceName: "uems-web",
        action: "account.password-changed",
        targetType: "USER_ACCOUNT",
        targetId: user.id,
        outcome: "SUCCEEDED",
      },
    });
  });

  await createSession(user.id);
  redirect("/dashboard");
}

export async function assignRoleAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const actor = await requirePermission("roles.manage", {}, "/dashboard/access");
  const email = normalizeEmail(formString(formData, "email"));
  const roleKey = formString(formData, "roleKey").trim().toUpperCase();
  const electionId = formString(formData, "electionId").trim() || null;
  const facultyId = formString(formData, "facultyId").trim() || null;
  const departmentId = formString(formData, "departmentId").trim() || null;

  if (
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
    email.length > 320 ||
    !/^[A-Z][A-Z0-9_]{1,63}$/.test(roleKey) ||
    [electionId, facultyId, departmentId].some((id) => id !== null && id.length > 128) ||
    (departmentId !== null && facultyId === null)
  ) {
    return { message: "Enter a valid active account, role, and scope. Department scopes also require a faculty." };
  }

  const prisma = getPrisma();
  const [target, role] = await Promise.all([
    prisma.user.findUnique({
      where: { email },
      select: { id: true, status: true, approvedAt: true, emailVerifiedAt: true },
    }),
    prisma.role.findUnique({ where: { key: roleKey }, select: { id: true, key: true } }),
  ]);
  if (
    !target ||
    target.id === actor.id ||
    target.status !== "ACTIVE" ||
    !target.approvedAt ||
    !target.emailVerifiedAt ||
    !role
  ) {
    return { message: "Role assignment was not applied. Check the target account and role." };
  }

  const [election, faculty, department] = await Promise.all([
    electionId ? prisma.election.findUnique({ where: { id: electionId }, select: { id: true } }) : null,
    facultyId ? prisma.faculty.findUnique({ where: { id: facultyId }, select: { id: true } }) : null,
    departmentId && facultyId
      ? prisma.department.findFirst({ where: { id: departmentId, facultyId }, select: { id: true } })
      : null,
  ]);
  if (
    (electionId && !election) ||
    (facultyId && !faculty) ||
    (departmentId && !department)
  ) {
    return { message: "One or more scope records were not found. Check the election, faculty, and department IDs." };
  }

  try {
    await prisma.$transaction(async (transaction) => {
      if (role.key === "SUPER_ADMIN" && !electionId && !facultyId && !departmentId) {
        await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended('uems-global-super-admins', 0))`;
      }

      await transaction.userRole.create({
        data: {
          userId: target.id,
          roleId: role.id,
          electionId,
          facultyId,
          departmentId,
          assignedById: actor.id,
        },
      });
      await transaction.userSession.updateMany({
        where: { userId: target.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await transaction.auditEvent.create({
        data: {
          actorId: actor.id,
          serviceName: "uems-web",
          action: "access.role-assigned",
          targetType: "USER_ROLE",
          targetId: target.id,
          outcome: "SUCCEEDED",
          metadata: {
            role: role.key,
            scope: { electionId, facultyId, departmentId },
          },
        },
      });
    });
  } catch (error) {
    if (isUniqueConstraintError(error)) {
      return { message: "That active role assignment already exists for the selected scope." };
    }
    throw error;
  }

  return {
    success: true,
    message: "Role assigned. The account's existing sessions were revoked and must sign in again.",
  };
}

export async function revokeRoleAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const actor = await requirePermission("roles.manage", {}, "/dashboard/access");
  const assignmentId = formString(formData, "assignmentId").trim();
  if (!assignmentId || assignmentId.length > 128) {
    return { message: "Select a valid role assignment." };
  }

  const prisma = getPrisma();
  const assignment = await prisma.userRole.findFirst({
    where: { id: assignmentId, revokedAt: null },
    include: {
      role: { select: { key: true, name: true } },
      user: { select: { id: true } },
    },
  });
  if (!assignment || assignment.user.id === actor.id) {
    return { message: "That role assignment cannot be revoked." };
  }

  const result = await prisma.$transaction(async (transaction) => {
    if (
      assignment.role.key === "SUPER_ADMIN" &&
      !assignment.electionId &&
      !assignment.facultyId &&
      !assignment.departmentId
    ) {
      await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended('uems-global-super-admins', 0))`;
      const activeGlobalSuperAdmins = await transaction.userRole.count({
        where: {
          role: { key: "SUPER_ADMIN" },
          user: {
            status: "ACTIVE",
            approvedAt: { not: null },
            emailVerifiedAt: { not: null },
          },
          electionId: null,
          facultyId: null,
          departmentId: null,
          revokedAt: null,
        },
      });
      if (activeGlobalSuperAdmins <= 1) {
        return false;
      }
    }

    const revoked = await transaction.userRole.updateMany({
      where: { id: assignment.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    if (revoked.count !== 1) {
      return false;
    }

    await transaction.userSession.updateMany({
      where: { userId: assignment.user.id, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await transaction.auditEvent.create({
      data: {
        actorId: actor.id,
        serviceName: "uems-web",
        action: "access.role-revoked",
        targetType: "USER_ROLE",
        targetId: assignment.user.id,
        outcome: "SUCCEEDED",
        metadata: { role: assignment.role.key },
      },
    });
    return true;
  });

  if (!result) {
    return { message: "That role could not be revoked. Keep at least one active global super administrator." };
  }
  return {
    success: true,
    message: "Role revoked. The account's existing sessions were revoked and must sign in again.",
  };
}

export async function reviewAccountAction(
  _previousState: AuthActionState,
  formData: FormData,
): Promise<AuthActionState> {
  const actor = await requirePermission("account.approve", {}, "/dashboard/accounts");
  const accountId = formString(formData, "accountId").trim();
  const decision = formString(formData, "decision");
  if (
    !accountId ||
    accountId.length > 128 ||
    (decision !== "APPROVE" && decision !== "REJECT")
  ) {
    return { message: "Select a valid account and review decision." };
  }

  const prisma = getPrisma();
  const now = new Date();
  const review = await prisma.$transaction(async (transaction) => {
    const account = await transaction.user.findFirst({
      where: { id: accountId, status: "PENDING" },
      select: {
        id: true,
        emailVerifiedAt: true,
        studentProfile: { select: { firstName: true, lastName: true } },
        staffProfile: { select: { firstName: true, lastName: true } },
      },
    });
    if (!account || account.id === actor.id) {
      return null;
    }

    const nextStatus =
      decision === "REJECT" ? "REJECTED" : account.emailVerifiedAt ? "ACTIVE" : "PENDING";
    const updated = await transaction.user.updateMany({
      where: { id: account.id, status: "PENDING" },
      data: {
        status: nextStatus,
        approvedAt: decision === "APPROVE" ? now : null,
        approvedById: actor.id,
      },
    });
    if (updated.count !== 1) {
      return null;
    }

    if (decision === "REJECT") {
      await transaction.emailVerificationToken.updateMany({
        where: { userId: account.id, consumedAt: null },
        data: { consumedAt: now },
      });
      await transaction.userSession.updateMany({
        where: { userId: account.id, revokedAt: null },
        data: { revokedAt: now },
      });
    }

    await transaction.auditEvent.create({
      data: {
        actorId: actor.id,
        serviceName: "uems-web",
        action: decision === "APPROVE" ? "account.approved" : "account.rejected",
        targetType: "USER_ACCOUNT",
        targetId: account.id,
        outcome: nextStatus,
      },
    });
    return { status: nextStatus };
  });

  if (!review) {
    return { message: "This account was already reviewed or is not eligible for review." };
  }
  return {
    success: true,
    message:
      decision === "REJECT"
        ? "The account was rejected and any active sessions or unused verification links were revoked."
        : review.status === "ACTIVE"
          ? "The account was approved and activated."
          : "The account was approved. It can sign in after the user verifies their email.",
  };
}
