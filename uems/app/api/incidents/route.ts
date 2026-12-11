import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthContext, type AuthContext } from "@/lib/auth/session";
import { hasPermission, hasGlobalPermission } from "@/lib/auth/authorization";
import { hasValidMutationOrigin } from "@/lib/auth/csrf";
import { enforceRateLimit, RateLimitError } from "@/lib/auth/rate-limit";
import { setRlsContextOnTransaction, withRlsContext } from "@/lib/db/rls-context";
import { IncidentInputError, incidentCategories, parseIncidentInput } from "@/lib/incidents/validation";

export const runtime = "nodejs";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MANAGE_PERMISSION = "complaint.manage";

function complaintScope(auth: AuthContext) {
  const global = hasGlobalPermission(auth, MANAGE_PERMISSION);
  const electionIds = [...new Set(auth.roles.filter((role) => role.permissions.includes(MANAGE_PERMISSION) && role.scopeType === "ELECTION" && role.scopeId).map((role) => role.scopeId as string))];
  return { global, electionIds, canManage: global || electionIds.length > 0 };
}

export async function GET(request: Request) {
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: "Authentication is required." }, { status: 401 });
  const scope = complaintScope(auth);
  const params = new URL(request.url).searchParams;
  const rawLimit = params.get("limit");
  const limit = rawLimit === null ? 25 : Number(rawLimit);
  if (!Number.isInteger(limit) || limit < 1 || limit > 100) return NextResponse.json({ error: "Limit must be a whole number from 1 to 100." }, { status: 400 });
  const category = params.get("category");
  const status = params.get("status");
  if (category && !incidentCategories.includes(category as typeof incidentCategories[number])) return NextResponse.json({ error: "Unsupported incident category." }, { status: 400 });
  if (status && !["OPEN", "INVESTIGATING", "RESOLVED", "CLOSED"].includes(status)) return NextResponse.json({ error: "Unsupported incident status." }, { status: 400 });
  const electionFilter = scope.global ? {} : scope.electionIds.length ? { electionId: { in: scope.electionIds } } : { electionId: { in: [] as string[] } };
  const rows = await withRlsContext({
    userId: auth.userId, electionIds: scope.electionIds, canManageComplaints: scope.canManage, globalComplaintAccess: scope.global,
  }, (tx) => tx.complaintIncident.findMany({
    where: {
      ...(scope.canManage ? electionFilter : { reportedBy: auth.userId }),
      ...(category ? { category: category as typeof incidentCategories[number] } : {}),
      ...(status ? { status: status as "OPEN" | "INVESTIGATING" | "RESOLVED" | "CLOSED" } : {}),
    },
    orderBy: { createdAt: "desc" }, take: limit,
    select: {
      id: true, electionId: true, category: true, status: true, description: true, evidenceRef: true, resolution: true, createdAt: true, resolvedAt: true, ownerId: true,
      electionIdRelation: { select: { title: true } },
      ...(scope.canManage ? { reportedByRelation: { select: { id: true, fullName: true } }, ownerIdRelation: { select: { id: true, fullName: true } } } : {}),
    },
  }));
  return NextResponse.json({ incidents: rows });
}

export async function POST(request: Request) {
  if (!hasValidMutationOrigin(request)) return NextResponse.json({ error: "Request origin rejected." }, { status: 403 });
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: "Authentication is required." }, { status: 401 });
  let input: unknown;
  try {
    if (Number(request.headers.get("content-length") || "0") > 16384) return NextResponse.json({ error: "Request is too large." }, { status: 413 });
    input = await request.json();
  } catch { return NextResponse.json({ error: "Invalid JSON request." }, { status: 400 }); }
  let parsed: ReturnType<typeof parseIncidentInput>;
  try { parsed = parseIncidentInput(input); }
  catch (error) { if (error instanceof IncidentInputError) return NextResponse.json({ error: error.message }, { status: 400 }); return NextResponse.json({ error: "Invalid incident report." }, { status: 400 }); }
  const { category, description, evidenceRef, electionId } = parsed;
  try { await enforceRateLimit("incident-create:" + auth.userId, "INCIDENT_CREATE", 10, 3600); }
  catch (error) {
    if (error instanceof RateLimitError) return NextResponse.json({ error: error.message }, { status: 429, headers: { "Retry-After": "3600" } });
    return NextResponse.json({ error: "Incident security controls are temporarily unavailable." }, { status: 503 });
  }
  try {
    const incident = await prisma.$transaction(async (tx) => {
      await setRlsContextOnTransaction(tx, { userId: auth.userId });
      if (electionId) {
        const election = await tx.election.findUnique({ where: { id: electionId }, select: { id: true } });
        if (!election) throw new Error("ELECTION_NOT_FOUND");
      }
      const created = await tx.complaintIncident.create({
        data: { electionId: electionId as string | null, reportedBy: auth.userId, category, description, evidenceRef, status: "OPEN" },
        select: { id: true, electionId: true, category: true, status: true, createdAt: true },
      });
      await tx.$executeRaw`INSERT INTO audit.audit_event (actor, action, target, outcome, correlation_ref) VALUES (${ "user:" + auth.userId }, ${"INCIDENT_REPORTED"}, ${created.id}, ${"SUCCESS"}, ${created.electionId ?? "PLATFORM"})`;
      return created;
    }, { isolationLevel: "Serializable", maxWait: 5000, timeout: 10000 });
    return NextResponse.json({ incident }, { status: 201 });
  } catch (error) {
    if (error instanceof Error && error.message === "ELECTION_NOT_FOUND") return NextResponse.json({ error: "Election not found." }, { status: 404 });
    return NextResponse.json({ error: "The incident report could not be saved." }, { status: 500 });
  }
}
