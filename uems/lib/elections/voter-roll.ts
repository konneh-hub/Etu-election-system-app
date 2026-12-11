import type { Prisma, InstitutionMemberType } from "@prisma/client";

export type VoterCsvRow = {
  rowNumber: number;
  institutionMemberRef: string;
  memberType: string | null;
  contestPosition: string;
  faculty: string | null;
  department: string | null;
  year: string | null;
  membershipGroup: string | null;
};

export type ValidatedVoterRow = { contestId: string; voterRef: string };
export type VoterRowError = { row: number; message: string };
export type VoterRollValidation = {
  rows: ValidatedVoterRow[];
  errors: VoterRowError[];
  inputRows: number;
  acceptedRows: number;
  uniqueVoters: number;
  contestCounts: Array<{ contestId: string; position: string; count: number }>;
};

export class VoterCsvError extends Error {
  constructor(message: string) { super(message); this.name = "VoterCsvError"; }
}

export function parseVoterCsv(source: string, maximumRows: number): VoterCsvRow[] {
  const text = source.replace(/^\uFEFF/, "");
  const matrix: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (quoted) {
      if (char === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else quoted = false;
      } else field += char;
      continue;
    }
    if (char === '"' && field.length === 0) { quoted = true; continue; }
    if (char === '"') throw new VoterCsvError("The CSV contains a quote in an invalid position.");
    if (char === ",") { row.push(field); field = ""; continue; }
    if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.some((cell) => cell.trim() !== "")) matrix.push(row);
      row = [];
      if (matrix.length > maximumRows + 1) throw new VoterCsvError("The CSV exceeds the configured row limit.");
      continue;
    }
    field += char;
  }
  if (quoted) throw new VoterCsvError("The CSV contains an unterminated quoted field.");
  row.push(field);
  if (row.some((cell) => cell.trim() !== "")) matrix.push(row);
  if (matrix.length < 2) throw new VoterCsvError("The CSV must contain a header and at least one voter row.");
  if (matrix.length - 1 > maximumRows) throw new VoterCsvError("The CSV exceeds the configured row limit.");

  const headers = matrix[0].map((header) => header.trim().toLocaleLowerCase("en"));
  if (new Set(headers).size !== headers.length) throw new VoterCsvError("The CSV contains duplicate column headers.");
  const required = ["institutionmemberref", "contestposition"];
  if (required.some((header) => !headers.includes(header))) {
    throw new VoterCsvError("The CSV must include institutionMemberRef and contestPosition columns.");
  }
  const allowed = new Set(["institutionmemberref", "contestposition", "membertype", "faculty", "department", "year", "membershipgroup"]);
  if (headers.some((header) => !allowed.has(header))) throw new VoterCsvError("The CSV contains an unsupported column. Allowed columns: institutionMemberRef, contestPosition, memberType, faculty, department, year, membershipGroup.");

  const column = (record: string[], name: string) => {
    const index = headers.indexOf(name);
    return index < 0 ? null : (record[index] ?? "").trim() || null;
  };
  return matrix.slice(1).map((record, index) => {
    if (record.length !== headers.length) throw new VoterCsvError("CSV row " + (index + 2) + " has a different number of columns from the header.");
    const institutionMemberRef = column(record, "institutionmemberref") ?? "";
    const contestPosition = column(record, "contestposition") ?? "";
    if (!institutionMemberRef || institutionMemberRef.length > 100) throw new VoterCsvError("CSV row " + (index + 2) + " has a missing or invalid institutionMemberRef.");
    if (!contestPosition || contestPosition.length > 150) throw new VoterCsvError("CSV row " + (index + 2) + " has a missing or invalid contestPosition.");
    return {
      rowNumber: index + 2,
      institutionMemberRef,
      contestPosition,
      memberType: column(record, "membertype"),
      faculty: column(record, "faculty"),
      department: column(record, "department"),
      year: column(record, "year"),
      membershipGroup: column(record, "membershipgroup"),
    };
  });
}

function normalize(value: string) { return value.trim().toLocaleLowerCase("en"); }
function includesNormalized(values: unknown, candidate: string): boolean {
  return Array.isArray(values) && values.some((value) => typeof value === "string" && normalize(value) === normalize(candidate));
}

export async function validateVoterRows(
  tx: Prisma.TransactionClient,
  electionId: string,
  rows: VoterCsvRow[],
): Promise<VoterRollValidation> {
  const election = await tx.election.findUnique({
    where: { id: electionId },
    select: {
      id: true,
      configuration: { select: { settings: true } },
      contests: { select: { id: true, position: true } },
    },
  });
  if (!election) throw new VoterCsvError("Election not found.");
  if (!election.configuration) throw new VoterCsvError("Create the election configuration before importing a voter roll.");
  const settings = election.configuration.settings as Prisma.JsonObject;
  const scope = (settings.eligibilityScope && typeof settings.eligibilityScope === "object" && !Array.isArray(settings.eligibilityScope))
    ? settings.eligibilityScope as Prisma.JsonObject : {};
  if (!Object.values(scope).some((value) => Array.isArray(value) && value.length > 0)) throw new VoterCsvError("Define at least one populated eligibility criterion before importing voters.");
  const contests = new Map(election.contests.map((contest) => [normalize(contest.position), contest]));
  if (contests.size === 0) throw new VoterCsvError("Create at least one contest before importing voters.");

  const errors: VoterRowError[] = [];
  const resultRows: ValidatedVoterRow[] = [];
  const seen = new Set<string>();
  const voterRefs = new Set<string>();
  const counts = new Map<string, number>();
  const refs = [...new Set(rows.map((row) => row.institutionMemberRef))];
  const affiliations: Array<{
    userId: string; institutionMemberRef: string; memberType: InstitutionMemberType; userIdRelation: { id: string };
  }> = [];
  const now = new Date();
  for (let start = 0; start < refs.length; start += 500) {
    const chunk = refs.slice(start, start + 500);
    const matches = await tx.institutionAffiliation.findMany({
      where: {
        institutionMemberRef: { in: chunk },
        verificationStatus: "VERIFIED",
        verifiedAt: { not: null },
        validFrom: { lte: now },
        OR: [{ validUntil: null }, { validUntil: { gt: now } }],
        userIdRelation: { is: { status: "ACTIVE", deletedAt: null } },
      },
      select: { userId: true, institutionMemberRef: true, memberType: true, userIdRelation: { select: { id: true } } },
    });
    affiliations.push(...matches);
  }
  const byRef = new Map<string, typeof affiliations>();
  for (const affiliation of affiliations) {
    const current = byRef.get(affiliation.institutionMemberRef) ?? [];
    current.push(affiliation);
    byRef.set(affiliation.institutionMemberRef, current);
  }

  const addError = (row: number, message: string) => { if (errors.length < 500) errors.push({ row, message }); };
  for (const row of rows) {
    const contest = contests.get(normalize(row.contestPosition));
    if (!contest) { addError(row.rowNumber, "Contest position does not match an election contest."); continue; }
    const matches = byRef.get(row.institutionMemberRef) ?? [];
    if (matches.length !== 1) {
      addError(row.rowNumber, matches.length === 0 ? "No active verified university affiliation matches this institutionMemberRef." : "The institutionMemberRef maps to multiple active verified affiliations.");
      continue;
    }
    const affiliation = matches[0];
    if (row.memberType && normalize(row.memberType) !== normalize(affiliation.memberType)) {
      addError(row.rowNumber, "memberType does not match the verified university affiliation.");
      continue;
    }
    if (Array.isArray(scope.memberTypes) && scope.memberTypes.length > 0 && !includesNormalized(scope.memberTypes, affiliation.memberType)) {
      addError(row.rowNumber, "The verified member type is outside the approved eligibility scope.");
      continue;
    }
    const attributes: Array<[string, string | null, string]> = [
      ["faculties", row.faculty, "faculty"],
      ["departments", row.department, "department"],
      ["membershipGroups", row.membershipGroup, "membershipGroup"],
    ];
    let attributeFailed = false;
    for (const [scopeKey, value, label] of attributes) {
      const allowed = scope[scopeKey];
      if (Array.isArray(allowed) && allowed.length > 0 && (!value || !includesNormalized(allowed, value))) {
        addError(row.rowNumber, label + " is missing or outside the approved eligibility scope.");
        attributeFailed = true;
        break;
      }
    }
    if (attributeFailed) continue;
    if (Array.isArray(scope.years) && scope.years.length > 0) {
      const year = row.year === null ? NaN : Number(row.year);
      if (!Number.isInteger(year) || !scope.years.some((allowed) => allowed === year)) {
        addError(row.rowNumber, "year is missing or outside the approved eligibility scope.");
        continue;
      }
    }
    const key = contest.id + ":" + affiliation.userId;
    if (seen.has(key)) { addError(row.rowNumber, "Duplicate voter and contest combination."); continue; }
    seen.add(key);
    resultRows.push({ contestId: contest.id, voterRef: affiliation.userId });
    voterRefs.add(affiliation.userId);
    counts.set(contest.id, (counts.get(contest.id) ?? 0) + 1);
  }
  for (const contest of election.contests) {
    if (!counts.has(contest.id)) addError(0, "Contest '" + contest.position + "' has no eligible voters in this file.");
  }
  return {
    rows: resultRows,
    errors,
    inputRows: rows.length,
    acceptedRows: resultRows.length,
    uniqueVoters: voterRefs.size,
    contestCounts: election.contests.map((contest) => ({ contestId: contest.id, position: contest.position, count: counts.get(contest.id) ?? 0 })),
  };
}
