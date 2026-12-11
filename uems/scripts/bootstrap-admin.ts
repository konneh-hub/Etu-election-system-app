import { PrismaClient } from "@prisma/client";
import { hashPassword, validatePassword } from "../lib/auth/password";

const prisma = new PrismaClient();

async function main() {
  const email = process.env.UEMS_BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  const fullName = process.env.UEMS_BOOTSTRAP_ADMIN_NAME?.trim();
  const password = process.env.UEMS_BOOTSTRAP_ADMIN_PASSWORD;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !fullName || fullName.length < 2 || fullName.length > 200 || !validatePassword(password)) {
    throw new Error("Set UEMS_BOOTSTRAP_ADMIN_EMAIL, UEMS_BOOTSTRAP_ADMIN_NAME and a 12+ character UEMS_BOOTSTRAP_ADMIN_PASSWORD in the process environment.");
  }

  const existingAdmin = await prisma.userRole.findFirst({
    where: {
      roleIdRelation: { code: "SYSTEM_ADMIN" },
      scopeType: "GLOBAL",
      revokedAt: null,
      validFrom: { lte: new Date() },
      OR: [{ validUntil: null }, { validUntil: { gt: new Date() } }],
      userIdRelation: { status: "ACTIVE", deletedAt: null },
    },
    select: { id: true },
  });
  if (existingAdmin) throw new Error("A system administrator already exists. Bootstrap is allowed only once.");

  const existingAccount = await prisma.userAccount.findUnique({ where: { email }, select: { id: true } });
  if (existingAccount) throw new Error("An account already uses this email. Resolve it through the authorized account-management workflow.");

  const role = await prisma.role.findUnique({ where: { code: "SYSTEM_ADMIN" }, select: { id: true } });
  if (!role) throw new Error("SYSTEM_ADMIN role is missing. Apply the Prisma migrations first.");

  const now = new Date();
  const account = await prisma.$transaction(async (tx) => {
    const user = await tx.userAccount.create({
      data: {
        email,
        fullName,
        passwordHash: await hashPassword(password),
        status: "ACTIVE",
      },
      select: { id: true, email: true },
    });
    // One-time deployment bootstrap exception: the first administrator grants
    // the initial global assignment to the account created by this controlled CLI.
    await tx.userRole.create({
      data: {
        userId: user.id,
        roleId: role.id,
        scopeType: "GLOBAL",
        scopeId: null,
        grantedBy: user.id,
        validFrom: now,
      },
    });
    await tx.$executeRaw`
      INSERT INTO audit.audit_event (actor, action, target, outcome)
      VALUES (${"bootstrap:" + user.id}, 'SYSTEM_ADMIN_BOOTSTRAP', ${user.id}, 'SUCCESS')
    `;
    return user;
  });
  process.stdout.write(`Bootstrapped the initial UEMS system administrator: ${account.email}\nRemove UEMS_BOOTSTRAP_ADMIN_* from the deployment environment now.\n`);
}

main().catch((error: unknown) => {
  process.stderr.write(`Bootstrap failed: ${error instanceof Error ? error.message : "unknown error"}\n`);
  process.exitCode = 1;
}).finally(async () => {
  await prisma.$disconnect();
});
