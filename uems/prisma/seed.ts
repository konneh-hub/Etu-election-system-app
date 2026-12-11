import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../lib/generated/prisma/client";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL must be set before seeding the database.");
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

const roles = [
  ["SUPER_ADMIN", "Super Administrator"],
  ["UNIVERSITY_ADMIN", "University Administrator"],
  ["ELECTION_MANAGER", "Election Commissioner / Manager"],
  ["STUDENT", "Student"],
  ["STAFF", "Lecturer / Staff"],
  ["OBSERVER", "Observer / Monitor"],
  ["AUDITOR", "Auditor"],
  ["RETURNING_OFFICER", "Returning Officer"],
  ["POLLING_OFFICER", "Polling Officer / Agent"],
  ["FINANCE_OFFICER", "Finance Officer"],
] as const;

const permissions = [
  ["account.profile.read", "Read permitted account profile fields"],
  ["account.profile.update", "Update permitted account profile fields"],
  ["account.approve", "Approve eligible accounts and review account status"],
  ["institutional-roster.manage", "Manage institutionally verified roster records"],
  ["institutional.configure", "Manage approved institutional configuration"],
  ["election.public.read", "Read public election information"],
  ["election.eligible.read", "Read elections for which the account is eligible"],
  ["election.manage", "Manage assigned election configuration and stages"],
  ["voter-list.manage", "Import, validate, review, and freeze voter lists"],
  ["candidate.nominate", "Submit an eligible candidate nomination"],
  ["candidate.review", "Review and decide assigned candidate nominations"],
  ["voting.activate", "Activate voting authorization for an eligible election"],
  ["voting.submit", "Submit one final ballot for an eligible election"],
  ["payment.reconcile", "Review payment verification and reconciliation records"],
  ["results.prepare", "Prepare a versioned election result"],
  ["results.review", "Review result totals and discrepancies"],
  ["results.certify", "Certify approved election results"],
  ["results.publish", "Publish certified election results"],
  ["complaints.submit", "Submit a complaint or appeal where permitted"],
  ["complaints.manage", "Manage assigned complaints and appeals"],
  ["audit.read", "Read audit events within the assigned scope"],
  ["reports.read", "Read reports allowed by the assigned role and scope"],
  ["system.manage", "Manage system-level configuration"],
  ["roles.manage", "Manage role and permission assignments"],
  ["monitor.read", "Read operational monitoring data"],
  ["polling.record-incident", "Record assigned polling incidents"],
] as const;

const roleGrants: Record<(typeof roles)[number][0], readonly (typeof permissions)[number][0][]> = {
  SUPER_ADMIN: [
    "account.profile.read",
    "account.profile.update",
    "account.approve",
    "institutional-roster.manage",
    "institutional.configure",
    "election.public.read",
    "election.eligible.read",
    "election.manage",
    "voter-list.manage",
    "candidate.review",
    "voting.activate",
    "payment.reconcile",
    "results.prepare",
    "results.review",
    "results.certify",
    "results.publish",
    "complaints.submit",
    "complaints.manage",
    "audit.read",
    "reports.read",
    "system.manage",
    "roles.manage",
    "monitor.read",
    "polling.record-incident",
  ],
  UNIVERSITY_ADMIN: [
    "account.profile.read",
    "account.approve",
    "institutional-roster.manage",
    "institutional.configure",
    "election.public.read",
    "voter-list.manage",
    "reports.read",
  ],
  ELECTION_MANAGER: [
    "election.public.read",
    "election.eligible.read",
    "election.manage",
    "voter-list.manage",
    "candidate.review",
    "voting.activate",
    "payment.reconcile",
    "results.prepare",
    "results.review",
    "complaints.manage",
    "reports.read",
  ],
  STUDENT: [
    "account.profile.read",
    "account.profile.update",
    "election.public.read",
    "election.eligible.read",
    "candidate.nominate",
    "voting.submit",
    "complaints.submit",
  ],
  STAFF: [
    "account.profile.read",
    "account.profile.update",
    "election.public.read",
    "election.eligible.read",
    "candidate.nominate",
    "voting.submit",
    "complaints.submit",
  ],
  OBSERVER: ["election.public.read", "monitor.read"],
  AUDITOR: ["election.public.read", "audit.read", "reports.read", "monitor.read"],
  RETURNING_OFFICER: [
    "election.public.read",
    "results.prepare",
    "results.review",
    "results.certify",
    "results.publish",
    "reports.read",
  ],
  POLLING_OFFICER: ["election.public.read", "polling.record-incident"],
  FINANCE_OFFICER: ["payment.reconcile", "reports.read"],
};

async function seedSystemAccessCatalog() {
  for (const [key, name] of roles) {
    await prisma.role.upsert({
      where: { key },
      update: { name, isSystem: true },
      create: { key, name, isSystem: true },
    });
  }

  for (const [key, description] of permissions) {
    await prisma.permission.upsert({
      where: { key },
      update: { description },
      create: { key, description },
    });
  }

  await prisma.$transaction(async (transaction) => {
    for (const [roleKey, permissionKeys] of Object.entries(roleGrants)) {
      const role = await transaction.role.findUniqueOrThrow({ where: { key: roleKey } });
      await transaction.rolePermission.deleteMany({ where: { roleId: role.id } });

      const permissionRecords = await transaction.permission.findMany({
        where: { key: { in: [...permissionKeys] } },
        select: { id: true },
      });

      if (permissionRecords.length !== permissionKeys.length) {
        throw new Error(`Permission catalog is incomplete for role ${roleKey}.`);
      }

      await transaction.rolePermission.createMany({
        data: permissionRecords.map(({ id }) => ({ roleId: role.id, permissionId: id })),
      });
    }
  });
}

seedSystemAccessCatalog()
  .catch((error: unknown) => {
    console.error("Failed to seed the UEMS system access catalog.", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
