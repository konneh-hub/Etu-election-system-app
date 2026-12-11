import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requirePermission, AuthorizationError } from "@/lib/auth/authorization";
import { hasValidMutationOrigin } from "@/lib/auth/csrf";
import { enforceRateLimit, RateLimitError } from "@/lib/auth/rate-limit";

export const runtime = "nodejs";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!hasValidMutationOrigin(request)) return NextResponse.json({ error: "Request origin rejected." }, { status: 403 });
  let auth;
  try { auth = await requirePermission("registration.review"); }
  catch (error) {
    if (error instanceof AuthorizationError) return NextResponse.json({ error: error.message }, { status: error.message.includes("Authentication") ? 401 : 403 });
    return NextResponse.json({ error: "Unable to authorize this action." }, { status: 500 });
  }
  try { await enforceRateLimit("access-review:" + auth.userId, "ADMIN_ACCESS_REVIEW", 60, 3600); }
  catch (error) {
    if (error instanceof RateLimitError) return NextResponse.json({ error: error.message }, { status: 429, headers: { "Retry-After": "3600" } });
    return NextResponse.json({ error: "Access-review security controls are temporarily unavailable." }, { status: 503 });
  }
  let input: Record<string, unknown>;
  try {
    if (Number(request.headers.get("content-length") || "0") > 8192) return NextResponse.json({ error: "Request is too large." }, { status: 413 });
    const body: unknown = await request.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    input = body as Record<string, unknown>;
  } catch { return NextResponse.json({ error: "Invalid request." }, { status: 400 }); }
  const decision = input.decision;
  const reason = typeof input.reason === "string" ? input.reason.trim() : "";
  if (!["APPROVED", "REJECTED", "CHANGES_REQUESTED"].includes(String(decision)) || reason.length < 5 || reason.length > 1000) {
    return NextResponse.json({ error: "Choose a valid decision and provide a reason between 5 and 1,000 characters." }, { status: 400 });
  }
  const { id } = await context.params;
  if (!uuidPattern.test(id)) return NextResponse.json({ error: "Access request not found." }, { status: 404 });

  try {
    const result = await prisma.$transaction(async (tx) => {
      const rows = await tx.$queryRaw<Array<{ id: string; status: string; email: string; linked_user_id: string | null }>>`SELECT id, status::text AS status, email::text AS email, linked_user_id FROM iam.registration_request WHERE id = ${id}::uuid FOR UPDATE`;
      if (!rows.length) throw new Error("NOT_FOUND");
      const row = rows[0];
      if (!["PENDING_REVIEW", "CHANGES_REQUESTED"].includes(row.status)) throw new Error("NOT_PENDING");
      const actor = await tx.userAccount.findUnique({ where: { id: auth.userId }, select: { email: true } });
      if (!actor) throw new Error("ACTOR_NOT_FOUND");
      if (row.linked_user_id === auth.userId || row.email.toLocaleLowerCase("en-US") === actor.email.toLocaleLowerCase("en-US")) throw new Error("SELF_REVIEW");
      const updated = await tx.registrationRequest.updateMany({
        where: { id, status: row.status as "PENDING_REVIEW" | "CHANGES_REQUESTED" },
        data: { status: decision as "APPROVED" | "REJECTED" | "CHANGES_REQUESTED", reviewedBy: auth.userId, reviewedAt: new Date(), decisionReason: reason },
      });
      if (updated.count !== 1) throw new Error("CONCURRENT_CHANGE");
      await tx.$executeRaw`INSERT INTO audit.audit_event (actor, action, target, outcome, correlation_ref) VALUES (${ "user:" + auth.userId }, ${"ACCESS_REQUEST_DECISION"}, ${id}, ${"SUCCESS"}, ${String(decision)})`;
      return { ok: true, requestId: id, decision };
    }, { isolationLevel: "Serializable", maxWait: 5000, timeout: 10000 });
    return NextResponse.json(result);
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    const errors: Record<string, { status: number; message: string }> = {
      NOT_FOUND: { status: 404, message: "Access request not found." },
      NOT_PENDING: { status: 409, message: "This request is no longer awaiting a decision." },
      ACTOR_NOT_FOUND: { status: 401, message: "The reviewing account is no longer available." },
      SELF_REVIEW: { status: 403, message: "You cannot approve or reject your own access request." },
      CONCURRENT_CHANGE: { status: 409, message: "The request changed while being reviewed. Refresh and try again." },
    };
    if (errors[code]) return NextResponse.json({ error: errors[code].message }, { status: errors[code].status });
    const dbCode = typeof error === "object" && error !== null && "code" in error ? String((error as { code: unknown }).code) : "";
    if (dbCode === "P2034") return NextResponse.json({ error: "The request changed concurrently. Refresh and try again." }, { status: 409 });
    return NextResponse.json({ error: "The access-request decision could not be saved." }, { status: 500 });
  }
}
