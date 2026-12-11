export const incidentCategories = ["COMPLAINT", "INCIDENT", "DISPUTE"] as const;
export type IncidentCategory = typeof incidentCategories[number];

export class IncidentInputError extends Error {
  constructor(message: string) { super(message); this.name = "IncidentInputError"; }
}

const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function isRecord(value: unknown): value is Record<string, unknown> { return typeof value === "object" && value !== null && !Array.isArray(value); }

export function parseIncidentInput(value: unknown) {
  if (!isRecord(value)) throw new IncidentInputError("Provide a valid incident report.");
  if (!incidentCategories.includes(value.category as IncidentCategory)) throw new IncidentInputError("Choose Complaint, Incident, or Dispute.");
  const description = typeof value.description === "string" ? value.description.trim() : "";
  if (description.length < 10 || description.length > 10000) throw new IncidentInputError("Describe the issue in 10 to 10,000 characters.");
  const evidenceRef = value.evidenceRef === undefined || value.evidenceRef === null ? "" : typeof value.evidenceRef === "string" ? value.evidenceRef.trim() : null;
  if (evidenceRef === null) throw new IncidentInputError("Evidence reference must be text.");
  if (evidenceRef.length > 2000) throw new IncidentInputError("Evidence reference must be 2,000 characters or fewer.");
  const electionId = value.electionId === undefined || value.electionId === null || value.electionId === "" ? null : value.electionId;
  if (electionId !== null && (typeof electionId !== "string" || !uuidPattern.test(electionId))) throw new IncidentInputError("Election reference is invalid.");
  return { category: value.category as IncidentCategory, description, evidenceRef: evidenceRef || null, electionId: electionId as string | null };
}
