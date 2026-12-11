import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, AuthorizationError } from "@/lib/auth/authorization";
import { hasValidMutationOrigin } from "@/lib/auth/csrf";
import { writeSecurityAudit } from "@/lib/auth/audit";
import { hashOpaqueToken, newOpaqueToken } from "@/lib/auth/password";
import { sendSecurityLink } from "@/lib/auth/email";
import { enforceRateLimit, RateLimitError } from "@/lib/auth/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!hasValidMutationOrigin(request)) return NextResponse.json({ error: "Request origin rejected." }, { status: 403 });
  let auth;
  try { auth = await requirePermission("account.manage"); }
  catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message.includes("Authentication") ? 401 : 403 });
    return NextResponse.json({ error: "Unable to authorize this action." }, { status: 500 });
  }

  try { await enforceRateLimit(`admin-create:${auth.userId}`, "ADMIN_ACCOUNT_CREATE", 30, 60 * 60); }
  catch (error) {
    if (error instanceof RateLimitError) return NextResponse.json({ error: error.message }, { status: 429, headers: { "Retry-After": "3600" } });
    return NextResponse.json({ error: "Security controls are temporarily unavailable." }, { status: 503 });
  }

  let input: Record<string, unknown>;
  try {
    if (Number(request.headers.get("content-length") || "0") > 16_384) return NextResponse.json({ error: "Invalid request." }, { status: 413 });
    input = await request.json();
  } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }

  const fullName = typeof input.fullName === "string" ? input.fullName.trim() : "";
  const email = typeof input.email === "string" ? input.email.trim().toLowerCase() : "";
  const roleCode = input.roleCode;
  const memberRef = typeof input.institutionMemberRef === "string" ? input.institutionMemberRef.trim() : "";
  if (fullName.length < 2 || fullName.length > 200 ||
      !email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      (roleCode !== "STUDENT" && roleCode !== "STAFF") ||
      memberRef.length < 2 || memberRef.length > 100) {
    return NextResponse.json({ error: "Provide a valid name, email, student/staff role and university ID." }, { status: 400 });
  }

  const role = await prisma.role.findUnique({ where: { code: roleCode }, select: { id: true } });
  if (!role) return NextResponse.json({ error: "The requested base role is not configured." }, { status: 500 });

  const token = newOpaqueToken();
  const tokenHash = hashOpaqueToken(token);
  const now = new Date();
  const invitationExpiresAt = new Date(now.getTime() + 24 * 60 * 60 * 1000);
  let userId: string;
  try {
    const user = await prisma.$transaction(async (tx) => {
      const created = await tx.userAccount.create({
        data: {
          email,
          fullName,
          status: "PENDING_ACTIVATION",
          invitationTokenHash: tokenHash,
          invitationExpiresAt,
        },
        select: { id: true, email: true, fullName: true },
      });
      await tx.userRole.create({
        data: {
          userId: created.id,
          roleId: role.id,
          scopeType: "GLOBAL",
          scopeId: null,
          grantedBy: auth.userId,
          validFrom: now,
        },
      });
      await tx.institutionAffiliation.create({
        data: {
          userId: created.id,
          institutionMemberRef: memberRef,
          memberType: roleCode,
          verificationSource: "ADMIN_INVITATION",
          verificationStatus: "PENDING",
          validFrom: now,
        },
      });
      return created;
    });
    userId = user.id;
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (message.includes("Unique constraint") || message.includes("unique constraint")) {
      return NextResponse.json({ error: "An account or affiliation with these details already exists." }, { status: 409 });
    }
    return NextResponse.json({ error: "The account could not be created. Check the database and required role configuration." }, { status: 500 });
  }

  let invitationUrl: string | undefined;
  if (process.env.NODE_ENV !== "production") {
    const baseUrl = process.env.APP_BASE_URL || new URL(request.url).origin;
    const url = new URL("/activate-account", baseUrl);
    url.searchParams.set("token", token);
    invitationUrl = url.toString();
  } else {
    try {
      await sendSecurityLink({ to: email, fullName, kind: "invitation", token });
    } catch {
      await prisma.userAccount.updateMany({
        where: { id: userId, invitationTokenHash: tokenHash },
        data: { invitationTokenHash: null, invitationExpiresAt: null },
      });
      await writeSecurityAudit({ actor: `user:${auth.userId}`, action: "ACCOUNT_INVITATION", target: userId, outcome: "FAILURE" });
      return NextResponse.json({ error: "The account was created but invitation delivery failed. Configure SMTP and issue a new invitation." }, { status: 503 });
    }
  }

  await writeSecurityAudit({ actor: `user:${auth.userId}`, action: "ACCOUNT_CREATE", target: userId, outcome: "SUCCESS" });
  await writeSecurityAudit({ actor: `user:${auth.userId}`, action: "ACCOUNT_INVITATION", target: userId, outcome: "SUCCESS" });
  return NextResponse.json({ ok: true, account: { id: userId, email, fullName, roleCode, status: "PENDING_ACTIVATION" }, ...(invitationUrl ? { invitationUrl } : {}) }, { status: 201 });
}
