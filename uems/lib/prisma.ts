import { PrismaClient } from "@prisma/client";

const prismaGlobal = globalThis as unknown as {
  uemsPrisma?: PrismaClient;
};

/** Reuse one Prisma connection pool during Next.js development hot reloads. */
export const prisma =
  prismaGlobal.uemsPrisma ??
  new PrismaClient({
    log: process.env.NODE_ENV === "development" ? ["warn", "error"] : ["error"],
  });

if (process.env.NODE_ENV !== "production") {
  prismaGlobal.uemsPrisma = prisma;
}
