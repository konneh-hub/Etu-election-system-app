import type { ElectionType } from "@prisma/client";

export type ElectionDraftInput = {
  title: string;
  description: string | null;
  type: ElectionType;
  timezone: string;
  nominationOpen: Date | null;
  nominationClose: Date | null;
  votingOpen: Date;
  votingClose: Date;
  eligibilityScope: {
    memberTypes?: Array<"STUDENT" | "STAFF" | "OTHER_APPROVED">;
    faculties?: string[];
    departments?: string[];
    years?: number[];
    membershipGroups?: string[];
  };
  contests: Array<{
    position: string;
    maxSelections: number;
    ballotInstructions: string | null;
    displayOrder: number;
  }>;
};

export class ElectionInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ElectionInputError";
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function optionalString(value: unknown, max: number, label: string): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || value.trim().length > max) throw new ElectionInputError(`${label} must be at most ${max} characters.`);
  return value.trim() || null;
}

function parseDate(value: unknown, label: string, required: boolean): Date | null {
  if ((value === undefined || value === null || value === "") && !required) return null;
  if (typeof value !== "string" || !value.trim()) throw new ElectionInputError(`${label} is required.`);
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) throw new ElectionInputError(`${label} must be a valid date and time.`);
  return parsed;
}

function stringArray(value: unknown, label: string, maxItems = 100, maxLength = 120): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > maxItems) throw new ElectionInputError(`${label} must be a list of at most ${maxItems} values.`);
  const values = value.map((item) => {
    if (typeof item !== "string" || !item.trim() || item.trim().length > maxLength) throw new ElectionInputError(`${label} contains an invalid value.`);
    return item.trim();
  });
  if (new Set(values.map((item) => item.toLocaleLowerCase("en"))).size !== values.length) throw new ElectionInputError(`${label} cannot contain duplicates.`);
  return values;
}

export function parseElectionDraft(value: unknown): ElectionDraftInput {
  if (!isRecord(value)) throw new ElectionInputError("Provide a valid election configuration.");
  const title = typeof value.title === "string" ? value.title.trim() : "";
  if (title.length < 3 || title.length > 200) throw new ElectionInputError("Election title must be between 3 and 200 characters.");
  const description = optionalString(value.description, 5000, "Description");
  if (!["SRC", "FACULTY", "DEPARTMENT"].includes(String(value.type))) throw new ElectionInputError("Choose a supported election type.");
  const timezone = typeof value.timezone === "string" ? value.timezone.trim() : "";
  if (!timezone || timezone.length > 100) throw new ElectionInputError("A valid election timezone is required.");
  try { new Intl.DateTimeFormat("en", { timeZone: timezone }).format(new Date()); }
  catch { throw new ElectionInputError("Use a valid IANA timezone for this election."); }

  const nominationOpen = parseDate(value.nominationOpen, "Nomination opening time", false);
  const nominationClose = parseDate(value.nominationClose, "Nomination closing time", false);
  const votingOpen = parseDate(value.votingOpen, "Voting opening time", true)!;
  const votingClose = parseDate(value.votingClose, "Voting closing time", true)!;
  if (votingClose <= votingOpen) throw new ElectionInputError("Voting must close after it opens.");
  if ((nominationOpen && !nominationClose) || (!nominationOpen && nominationClose)) throw new ElectionInputError("Provide both nomination opening and closing times, or leave both unset.");
  if (nominationOpen && nominationClose && nominationClose <= nominationOpen) throw new ElectionInputError("Nomination must close after it opens.");
  if (nominationClose && votingOpen && nominationClose > votingOpen) throw new ElectionInputError("Nomination must close no later than voting opens.");

  if (!Array.isArray(value.contests) || value.contests.length < 1 || value.contests.length > 100) throw new ElectionInputError("Add between 1 and 100 contests.");
  const seenPositions = new Set<string>();
  const contests = value.contests.map((item, index) => {
    if (!isRecord(item)) throw new ElectionInputError(`Contest ${index + 1} is invalid.`);
    const position = typeof item.position === "string" ? item.position.trim() : "";
    if (position.length < 2 || position.length > 150) throw new ElectionInputError(`Contest ${index + 1} needs a position name between 2 and 150 characters.`);
    const normalized = position.toLocaleLowerCase("en");
    if (seenPositions.has(normalized)) throw new ElectionInputError("Contest position names must be unique within an election.");
    seenPositions.add(normalized);
    const maxSelections = item.maxSelections === undefined ? 1 : item.maxSelections;
    if (!Number.isInteger(maxSelections) || Number(maxSelections) < 1 || Number(maxSelections) > 20) throw new ElectionInputError(`Contest ${index + 1} has an invalid selection limit.`);
    const displayOrder = item.displayOrder === undefined ? index : item.displayOrder;
    if (!Number.isInteger(displayOrder) || Number(displayOrder) < 0 || Number(displayOrder) > 32767) throw new ElectionInputError(`Contest ${index + 1} has an invalid display order.`);
    return { position, maxSelections: Number(maxSelections), displayOrder: Number(displayOrder), ballotInstructions: optionalString(item.ballotInstructions, 2000, `Contest ${index + 1} instructions`) };
  });

  const scopeInput = value.eligibilityScope === undefined ? {} : value.eligibilityScope;
  if (!isRecord(scopeInput)) throw new ElectionInputError("Eligibility scope must be an object.");
  const allowedScopeKeys = new Set(["memberTypes", "faculties", "departments", "years", "membershipGroups"]);
  if (Object.keys(scopeInput).some((key) => !allowedScopeKeys.has(key))) throw new ElectionInputError("Eligibility scope contains unsupported fields.");
  let memberTypes: Array<"STUDENT" | "STAFF" | "OTHER_APPROVED"> | undefined;
  if (scopeInput.memberTypes !== undefined) {
    if (!Array.isArray(scopeInput.memberTypes) || scopeInput.memberTypes.some((item) => !["STUDENT", "STAFF", "OTHER_APPROVED"].includes(String(item)))) throw new ElectionInputError("Eligibility member types are invalid.");
    memberTypes = [...new Set(scopeInput.memberTypes as Array<"STUDENT" | "STAFF" | "OTHER_APPROVED">)];
  }
  const years = scopeInput.years;
  if (years !== undefined && (!Array.isArray(years) || years.length > 20 || years.some((year) => !Number.isInteger(year) || Number(year) < 1 || Number(year) > 20))) throw new ElectionInputError("Eligibility years must be whole numbers from 1 to 20.");
  const eligibilityScope = {
    ...(memberTypes ? { memberTypes } : {}),
    ...(stringArray(scopeInput.faculties, "Faculties") ? { faculties: stringArray(scopeInput.faculties, "Faculties") } : {}),
    ...(stringArray(scopeInput.departments, "Departments") ? { departments: stringArray(scopeInput.departments, "Departments") } : {}),
    ...(years !== undefined ? { years: [...new Set(years as number[])] } : {}),
    ...(stringArray(scopeInput.membershipGroups, "Membership groups") ? { membershipGroups: stringArray(scopeInput.membershipGroups, "Membership groups") } : {}),
  };

  return { title, description, type: value.type as ElectionType, timezone, nominationOpen, nominationClose, votingOpen, votingClose, eligibilityScope, contests };
}

export function validRequestSize(request: Request, maximumBytes = 64 * 1024): boolean {
  const length = request.headers.get("content-length");
  if (length && (!/^\d+$/.test(length) || Number(length) > maximumBytes)) return false;
  return true;
}
