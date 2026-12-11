import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getAuthContext } from "@/lib/auth/session";
import { hasPermission } from "@/lib/auth/authorization";
import { hasValidMutationOrigin } from "@/lib/auth/csrf";
import { enforceRateLimit, RateLimitError } from "@/lib/auth/rate-limit";
import { setRlsContextOnTransaction } from "@/lib/db/rls-context";
import { parseVoterCsv, validateVoterRows, VoterCsvError } from "@/lib/elections/voter-roll";

export const runtime = "nodejs";
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function positiveLimit(value: string | undefined, fallback: number, maximum: number) {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 ? Math.min(parsed, maximum) : fallback;
}

export async function POST(request: Request, context: { params: Promise<{ id: string; batchId: string }> }) {
  if (!hasValidMutationOrigin(request)) return NextResponse.json({ error: "Request origin rejected." }, { status: 403 });
  const auth = await getAuthContext();
  if (!auth) return NextResponse.json({ error: "Authentication is required." }, { status: 401 });
  const { id: electionId, batchId } = await context.params;
  if (!uuidPattern.test(electionId) || !uuidPattern.test(batchId)) return NextResponse.json({ error: "Voter-roll batch not found." }, { status: 404 });
  if (!hasPermission(auth, "election.approve", { scopeType: "ELECTION", scopeId: electionId })) {
    return NextResponse.json({ error: "You are not authorized to approve this voter roll." }, { status: 403 });
  }
  try { await enforceRateLimit("voter-roll-decision:" + auth.userId, "VOTER_ROLL_DECISION", 30, 3600); }
  catch (error) {
    if (error instanceof RateLimitError) return NextResponse.json({ error: error.message }, { status: 429, headers: { "Retry-After": "3600" } });
    return NextResponse.json({ error: "Voter-roll security controls are temporarily unavailable." }, { status: 503 });
  }

  let form: FormData;
  try { form = await request.formData(); }
  catch { return NextResponse.json({ error: "Provide a valid multipart approval request." }, { status: 400 }); }
  const decision = form.get("decision");
  const reasonValue = form.get("reason");
  const reason = typeof reasonValue === "string" ? reasonValue.trim() : "";
  if ((decision !== "APPROVED" && decision !== "RETURNED") || reason.length < 5 || reason.length > 1000) {
    return NextResponse.json({ error: "Choose Approved or Returned and provide a reason between 5 and 1,000 characters." }, { status: 400 });
  }

  let rows: ReturnType<typeof parseVoterCsv> | null = null;
  let sha256: string | null = null;
  if (decision === "APPROVED") {
    const candidate = form.get("file");
    if (!(candidate instanceof File) || candidate.size === 0) return NextResponse.json({ error: "Re-upload the exact CSV used for the validated preview." }, { status: 400 });
    const maxBytes = positiveLimit(process.env.UEMS_VOTER_ROLL_MAX_BYTES, 5 * 1024 * 1024, 20 * 1024 * 1024);
    const maxRows = positiveLimit(process.env.UEMS_VOTER_ROLL_MAX_ROWS, 50000, 100000);
    if (candidate.size > maxBytes) return NextResponse.json({ error: "Upload exceeds the configured size limit." }, { status: 413 });
    if (!candidate.name.toLowerCase().endsWith(".csv") || (candidate.type && !["text/csv", "application/csv", "application/vnd.ms-excel", "text/plain"].includes(candidate.type))) return NextResponse.json({ error: "Only CSV files are accepted." }, { status: 415 });
    try {
      const bytes = await candidate.arrayBuffer();
      sha256 = createHash("sha256").update(Buffer.from(bytes)).digest("hex");
      rows = parseVoterCsv(new TextDecoder("utf-8", { fatal: true }).decode(bytes), maxRows);
    } catch (error) {
      return NextResponse.json({ error: error instanceof Error ? error.message : "The CSV is invalid." }, { status: 400 });
    }
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const locked = await tx.$queryRawUnsafe<Array<{ state: string }>>(
        "SELECT state::text AS state FROM election.election WHERE id = $1::uuid FOR UPDATE", electionId
      );
      if (!locked.length) throw new Error("NOT_FOUND");
      if (!["DRAFT", "SCHEDULED"].includes(locked[0].state)) throw new Error("ELECTION_LOCKED");
      const batch = await tx.importBatch.findFirst({
        where: { id: batchId, electionId, status: "VALIDATED", errorRows: 0 },
        select: { id: true, uploadedBy: true, errorReport: true, totalRows: true },
      });
      if (!batch) throw new Error("BATCH_NOT_VALIDATED");
      const approval = await tx.approval.findFirst({
        where: { electionId, subjectType: "VOTER_ROLL", subjectId: batchId, decision: "PENDING" },
        select: { id: true, requestedBy: true },
      });
      if (!approval) throw new Error("APPROVAL_NOT_PENDING");
      if (approval.requestedBy === auth.userId || batch.uploadedBy === auth.userId) throw new Error("SEPARATION_OF_DUTIES");

      if (decision === "RETURNED") {
        const updated = await tx.approval.updateMany({
          where: { id: approval.id, decision: "PENDING" },
          data: { decision: "RETURNED", approvedBy: auth.userId, reason, decidedAt: new Date() },
        });
        if (updated.count !== 1) throw new Error("APPROVAL_CONFLICT");
        await tx.importBatch.update({ where: { id: batchId }, data: { status: "REJECTED" } });
        await tx.$executeRawUnsafe(
          "INSERT INTO audit.audit_event (actor, action, target, outcome, correlation_ref) VALUES ($1, $2, $3, $4, $5)",
          "user:" + auth.userId, "VOTER_ROLL_DECISION", electionId, "RETURNED", batchId
        );
        return { electionId, batchId, decision: "RETURNED", activeRowsChanged: false };
      }

      const report = batch.errorReport && typeof batch.errorReport === "object" && !Array.isArray(batch.errorReport)
        ? batch.errorReport as { sha256?: unknown } : null;
      if (!sha256 || typeof report?.sha256 !== "string" || report.sha256 !== sha256 || !rows) throw new Error("FILE_CHECKSUM_MISMATCH");
      const checked = await validateVoterRows(tx, electionId, rows);
      if (checked.errors.length > 0 || checked.inputRows !== batch.totalRows || checked.acceptedRows !== batch.totalRows) throw new Error("FILE_REVALIDATION_FAILED");
      if (batch.totalRows === 0 || checked.rows.length === 0) throw new Error("EMPTY_ROLL");

      await setRlsContextOnTransaction(tx, {
        userId: auth.userId, electionIds: [electionId], canManageVoterRoll: true,
      });
      await tx.voterEligibility.updateMany({
        where: { electionId, status: "ACTIVE" },
        data: { status: "REMOVED" },
      });
      await tx.$executeRawUnsafe(
        'INSERT INTO election.voter_eligibility (election_id, contest_id, voter_ref, status, import_batch_id, source) ' +
        'SELECT $2::uuid, staged.contest_id::uuid, staged.voter_ref::uuid, \'ACTIVE\'::election."EligibilityStatus", $1::uuid, \'IMPORT\'::election."EligibilitySource" ' +
        'FROM jsonb_to_recordset($3::jsonb) AS staged(contest_id text, voter_ref text) ' +
        'ON CONFLICT (contest_id, voter_ref) DO UPDATE SET status = \'ACTIVE\'::election."EligibilityStatus", import_batch_id = EXCLUDED.import_batch_id, source = \'IMPORT\'::election."EligibilitySource" ' +
        'WHERE election.voter_eligibility.election_id = EXCLUDED.election_id',
        batchId, electionId, JSON.stringify(checked.rows)
      );
      const updatedApproval = await tx.approval.updateMany({
        where: { id: approval.id, decision: "PENDING" },
        data: { decision: "APPROVED", approvedBy: auth.userId, reason, decidedAt: new Date() },
      });
      if (updatedApproval.count !== 1) throw new Error("APPROVAL_CONFLICT");
      await tx.importBatch.update({ where: { id: batchId }, data: { status: "CONFIRMED", confirmedAt: new Date() } });
      await tx.$executeRawUnsafe(
        "INSERT INTO audit.audit_event (actor, action, target, outcome, correlation_ref) VALUES ($1, $2, $3, $4, $5)",
        "user:" + auth.userId, "VOTER_ROLL_APPROVED_AND_APPLIED", electionId, "SUCCESS", batchId
      );
      return { electionId, batchId, decision: "APPROVED", activeRowsChanged: true, activeRows: checked.rows.length, uniqueVoters: checked.uniqueVoters };
    }, { isolationLevel: "Serializable", maxWait: 5000, timeout: 30000 });
    return NextResponse.json({ ok: true, ...result });
  } catch (error) {
    const code = error instanceof Error ? error.message : "";
    const mapped: Record<string, { status: number; message: string }> = {
      NOT_FOUND: { status: 404, message: "Election not found." },
      ELECTION_LOCKED: { status: 409, message: "The voter roll cannot be changed in the election's current state." },
      BATCH_NOT_VALIDATED: { status: 409, message: "The voter-roll batch is not validated or contains errors." },
      APPROVAL_NOT_PENDING: { status: 409, message: "No pending approval exists for this voter-roll batch." },
      SEPARATION_OF_DUTIES: { status: 403, message: "The voter-roll uploader or requester cannot approve their own import." },
      APPROVAL_CONFLICT: { status: 409, message: "The approval changed concurrently. Refresh and try again." },
      FILE_CHECKSUM_MISMATCH: { status: 409, message: "The uploaded CSV does not match the file used for the preview." },
      FILE_REVALIDATION_FAILED: { status: 409, message: "The file no longer passes validation against current accounts, affiliations, scope, and contests. Create a new preview." },
      EMPTY_ROLL: { status: 409, message: "An empty voter roll cannot be approved." },
    };
    if (mapped[code]) return NextResponse.json({ error: mapped[code].message }, { status: mapped[code].status });
    if (error instanceof VoterCsvError) return NextResponse.json({ error: error.message }, { status: 400 });
    const dbCode = typeof error === "object" && error !== null && "code" in error ? String((error as { code: unknown }).code) : "";
    if (dbCode === "P2034" || dbCode === "P2002") return NextResponse.json({ error: "The voter roll changed concurrently or conflicts with existing records. Refresh and review the batch." }, { status: 409 });
    return NextResponse.json({ error: "The voter-roll decision could not be completed." }, { status: 500 });
  }
}
