import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthContext } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/authorization";
import { hasValidMutationOrigin } from "@/lib/auth/csrf";
import { enforceRateLimit, RateLimitError } from "@/lib/auth/rate-limit";
import { parseVoterCsv, validateVoterRows, VoterCsvError } from "@/lib/elections/voter-roll";

export const runtime = "nodejs";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function positiveLimit(value: string | undefined, fallback: number, maximum: number) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? Math.min(parsed, maximum) : fallback;
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  if (!hasValidMutationOrigin(request)) return NextResponse.json({ error: "Request origin rejected." }, { status: 403 });
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: "Authentication is required." }, { status: 401 });
  const { id: electionId } = await context.params;
  if (!uuidPattern.test(electionId)) return NextResponse.json({ error: "Election not found." }, { status: 404 });
  if (!hasPermission(auth, "voter_roll.manage", { scopeType: "ELECTION", scopeId: electionId })) {
    return NextResponse.json({ error: "You are not authorized to manage this election's voter roll." }, { status: 403 });
  }
  try { await enforceRateLimit("voter-roll-preview:" + auth.userId, "VOTER_ROLL_PREVIEW", 20, 3600); }
  catch (error) {
    if (error instanceof RateLimitError) return NextResponse.json({ error: error.message }, { status: 429, headers: { "Retry-After": "3600" } });
    return NextResponse.json({ error: "Voter-roll security controls are temporarily unavailable." }, { status: 503 });
  }

  const maxBytes = positiveLimit(process.env.UEMS_VOTER_ROLL_MAX_BYTES, 5 * 1024 * 1024, 20 * 1024 * 1024);
  const maxRows = positiveLimit(process.env.UEMS_VOTER_ROLL_MAX_ROWS, 50000, 100000);
  const declaredLength = request.headers.get("content-length");
  if (declaredLength && (!/^\d+$/.test(declaredLength) || Number(declaredLength) > maxBytes + 128 * 1024)) {
    return NextResponse.json({ error: "Upload exceeds the configured size limit." }, { status: 413 });
  }

  let form: FormData;
  try { form = await request.formData(); }
  catch { return NextResponse.json({ error: "Provide a multipart form with a CSV file." }, { status: 400 }); }
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: "Choose a non-empty CSV file." }, { status: 400 });
  if (file.size > maxBytes) return NextResponse.json({ error: "Upload exceeds the configured size limit." }, { status: 413 });
  if (!file.name.toLowerCase().endsWith(".csv") || (file.type && !["text/csv", "application/csv", "application/vnd.ms-excel", "text/plain"].includes(file.type))) {
    return NextResponse.json({ error: "Only CSV files are accepted." }, { status: 415 });
  }

  let bytes: ArrayBuffer;
  let source: string;
  try {
    bytes = await file.arrayBuffer();
    source = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch { return NextResponse.json({ error: "The CSV must be valid UTF-8 text." }, { status: 400 }); }
  const sha256 = createHash("sha256").update(Buffer.from(bytes)).digest("hex");
  let rows;
  let validation;
  try {
    rows = parseVoterCsv(source, maxRows);
    validation = await prisma.$transaction(async (tx) => {
      const election = await tx.election.findUnique({ where: { id: electionId }, select: { state: true } });
      if (!election) throw new VoterCsvError("Election not found.");
      if (!["DRAFT", "SCHEDULED"].includes(election.state)) throw new VoterCsvError("Voter rolls can only be imported before the election opens and before it is closed.");
      const pending = await tx.approval.findFirst({
        where: { electionId, subjectType: "VOTER_ROLL", decision: "PENDING" },
        select: { id: true },
      });
      if (pending) throw new VoterCsvError("A voter-roll approval is already pending for this election.");
      const checked = await validateVoterRows(tx, electionId, rows);
      const fileName = file.name.replace(/[^\w.-]/g, "_").slice(0, 180) || "voter-roll.csv";
      const batch = await tx.importBatch.create({
        data: {
          electionId, uploadedBy: auth.userId, fileName, totalRows: checked.inputRows, errorRows: checked.errors.length,
          status: checked.errors.length === 0 ? "VALIDATED" : "STAGED",
          errorReport: {
            sha256,
            errors: checked.errors,
            summary: {
              inputRows: checked.inputRows, acceptedRows: checked.acceptedRows, uniqueVoters: checked.uniqueVoters,
              contestCounts: checked.contestCounts,
            },
            storageNote: "No raw voter rows are stored. The exact same CSV must be uploaded again by an authorized reviewer to approve and apply this batch.",
          },
        },
        select: { id: true, status: true, totalRows: true, errorRows: true, createdAt: true },
      });
      let approvalId: string | null = null;
      if (checked.errors.length === 0) {
        const approval = await tx.approval.create({
          data: {
            electionId, subjectType: "VOTER_ROLL", subjectId: batch.id, requestedBy: auth.userId,
            decision: "PENDING", reason: "Voter-roll file passed validation and is awaiting independent approval.",
          },
          select: { id: true },
        });
        approvalId = approval.id;
      }
      await tx.$executeRawUnsafe(
        "INSERT INTO audit.audit_event (actor, action, target, outcome, correlation_ref) VALUES ($1, $2, $3, $4, $5)",
        "user:" + auth.userId, "VOTER_ROLL_IMPORT_PREVIEW", electionId,
        checked.errors.length === 0 ? "SUCCESS" : "FAILURE", batch.id
      );
      return { batch, approvalId, checked };
    }, { isolationLevel: "Serializable", maxWait: 5000, timeout: 20000 });
  } catch (error) {
    const message = error instanceof VoterCsvError ? error.message : "";
    if (message) return NextResponse.json({ error: message }, { status: message === "Election not found." ? 404 : /CSV|row limit|column|header|quoted field|UTF-8|institutionMemberRef|contestPosition/i.test(message) ? 400 : 409 });
    if (error instanceof Error && /CSV/.test(error.message)) return NextResponse.json({ error: error.message }, { status: 400 });
    const dbCode = typeof error === "object" && error !== null && "code" in error ? String((error as { code: unknown }).code) : "";
    if (dbCode === "P2034") return NextResponse.json({ error: "The election changed while the voter roll was being checked. Retry the preview." }, { status: 409 });
    return NextResponse.json({ error: "The voter-roll preview could not be saved." }, { status: 500 });
  }

  return NextResponse.json({
    ok: true,
    batch: validation.batch,
    approvalId: validation.approvalId,
    summary: {
      inputRows: validation.checked.inputRows,
      acceptedRows: validation.checked.acceptedRows,
      uniqueVoters: validation.checked.uniqueVoters,
      contestCounts: validation.checked.contestCounts,
      errors: validation.checked.errors,
    },
    requiresCorrection: validation.checked.errors.length > 0,
    requiresIndependentApproval: validation.checked.errors.length === 0,
  }, { status: 201 });
}
