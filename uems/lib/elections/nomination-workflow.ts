export type NominationStatus =
  | "DRAFT"
  | "SUBMITTED"
  | "UNDER_REVIEW"
  | "NEEDS_CORRECTION"
  | "APPROVED"
  | "REJECTED"
  | "WITHDRAWN";

export type NominationActor = "APPLICANT" | "REVIEWER";

export function isAllowedNominationTransition(
  actor: NominationActor,
  from: NominationStatus,
  to: NominationStatus,
): boolean {
  if (actor === "APPLICANT") {
    return (from === "DRAFT" || from === "NEEDS_CORRECTION") && to === "SUBMITTED";
  }
  return (
    (from === "SUBMITTED" && to === "UNDER_REVIEW") ||
    (from === "UNDER_REVIEW" && (to === "APPROVED" || to === "REJECTED" || to === "NEEDS_CORRECTION"))
  );
}
