import "server-only";

import { prisma } from "@/lib/prisma";

type AuditOutcome = "SUCCESS" | "FAILURE" | "DENIED" | "EXPIRED" | "REVOKED";

export async function writeSecurityAudit(input: {
  actor: string;
  action: string;
  target?: string | null;
  outcome: AuditOutcome;
  correlationRef?: string | null;
}): Promise<void> {
  await prisma.$executeRaw`
    INSERT INTO audit.audit_event (actor, action, target, outcome, correlation_ref)
    VALUES (
      ${input.actor.slice(0, 180)},
      ${input.action.slice(0, 80)},
      ${input.target?.slice(0, 180) ?? null},
      ${input.outcome},
      ${input.correlationRef?.slice(0, 180) ?? null}
    )
  `;
}
