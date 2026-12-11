import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client";

async function main() {
  const connectionString = process.env.DATABASE_URL;
  const adminEmail = process.env.UEMS_BOOTSTRAP_ADMIN_EMAIL?.trim().toLowerCase();
  if (!connectionString) {
    throw new Error("DATABASE_URL must be set before bootstrapping an administrator.");
  }
  if (!adminEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(adminEmail)) {
    throw new Error("Set UEMS_BOOTSTRAP_ADMIN_EMAIL to the approved administrator email.");
  }

  const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  try {
    await prisma.$transaction(async (transaction) => {
      await transaction.$queryRaw`SELECT pg_advisory_xact_lock(hashtextextended('uems-global-super-admins', 0))`;
      const activeAdministrators = await transaction.userRole.count({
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

      if (activeAdministrators !== 0) {
        throw new Error("A global active Super Administrator already exists; bootstrap is allowed only once.");
      }

      const account = await transaction.user.findUnique({
        where: { email: adminEmail },
        select: { id: true, status: true, approvedAt: true, emailVerifiedAt: true },
      });
      if (
        !account ||
        account.status !== "ACTIVE" ||
        !account.approvedAt ||
        !account.emailVerifiedAt
      ) {
        throw new Error("Bootstrap target must already be an active, approved, email-verified account.");
      }

      const role = await transaction.role.findUnique({
        where: { key: "SUPER_ADMIN" },
        select: { id: true },
      });
      if (!role) {
        throw new Error("System roles are missing; run the database seed before bootstrapping.");
      }

      await transaction.userRole.create({
        data: { userId: account.id, roleId: role.id },
      });
      await transaction.userSession.updateMany({
        where: { userId: account.id, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      await transaction.auditEvent.create({
        data: {
          actorId: account.id,
          serviceName: "uems-bootstrap",
          action: "access.initial-super-admin-bootstrapped",
          targetType: "USER_ROLE",
          targetId: account.id,
          outcome: "SUCCEEDED",
        },
      });
    });

    console.info(`Bootstrapped the first global Super Administrator for ${adminEmail}.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error("Could not bootstrap the first UEMS administrator.", error);
  process.exitCode = 1;
});
