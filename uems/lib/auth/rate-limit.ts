import "server-only";

import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";

export class RateLimitError extends Error {
  constructor() {
    super("Too many attempts. Please wait before trying again.");
    this.name = "RateLimitError";
  }
}

function opaqueActor(key: string): string {
  return `rl:${createHash("sha256").update(key).digest("hex")}`;
}

export async function enforceRateLimit(key: string, action: string, limit: number, windowSeconds: number): Promise<void> {
  const actor = opaqueActor(key);
  const rows = await prisma.$queryRaw<Array<{ allowed: boolean }>>`
    SELECT audit.consume_rate_limit(
      ${actor}, ${action}, ${limit}, ${windowSeconds}
    ) AS allowed
  `;
  if (!rows[0]?.allowed) throw new RateLimitError();
}
