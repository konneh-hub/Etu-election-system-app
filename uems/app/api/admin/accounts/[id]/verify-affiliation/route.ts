import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, AuthorizationError } from "@/lib/auth/authorization";
import { hasValidMutationOrigin } from "@/lib/auth/csrf";
import { writeSecurityAudit } from "@/lib/auth/audit";

export const runtime = "nodejs";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!hasValidMutationOrigin(request)) return NextResponse.json({ error: "Request origin rejected." }, { status: 403 });
  let auth;
  try { auth = await requirePermission("account.manage"); }
  catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message.includes("Authentication") ? 401 : 403 });
    return NextResponse.json({ error: "Unable to authorize this action." }, { status: 500 });
  }
  const { id } = await context.params;
  if (id === auth.userId) return NextResponse.json({ error: "You cannot verify your own university affiliation." }, { status: 403 });
  let input: Record<string, unknown>;
  try { input = await request.json(); } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const reason = typeof input.reason === "string" ? input.reason.trim() : "";
  if (reason.length < 8 || reason.length > 180) return NextResponse.json({ error: "Provide a verification reason between 8 and 180 characters." }, { status: 400 });

  const account = await prisma.userAccount.findUnique({ where: { id }, select: { id: true, deletedAt: true } });
  if (!account || account.deletedAt) return NextResponse.json({ error: "Account not found." }, { status: 404 });
  const affiliation = await prisma.institutionAffiliation.findFirst({
    where: { userId: id, verificationStatus: "PENDING" },
    orderBy: { createdAt: "desc" },
    select: { id: true, institutionMemberRef: true },
  });
  if (!affiliation) return NextResponse.json({ error: "No pending university affiliation is available for verification." }, { status: 409 });

  const changed = await prisma.institutionAffiliation.updateMany({
    where: { id: affiliation.id, userId: id, verificationStatus: "PENDING" },
    data: { verificationStatus: "VERIFIED", verifiedBy: auth.userId, verifiedAt: new Date(), verificationSource: "ADMIN_VERIFIED" },
  });
  if (changed.count !== 1) return NextResponse.json({ error: "Affiliation status changed. Refresh and try again." }, { status: 409 });
  await writeSecurityAudit({ actor: `user:${auth.userId}`, action: "AFFILIATION_VERIFY", target: id, outcome: "SUCCESS", correlationRef: reason });
  return NextResponse.json({ ok: true, message: "University affiliation marked verified." });
}
