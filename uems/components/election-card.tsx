import Link from "next/link";

type ElectionCardData = {
  slug: string;
  name: string;
  description: string | null;
  category: string;
  academicYear: string;
  term: string | null;
  status: string;
  votingOpensAt: Date | null;
  votingClosesAt: Date | null;
  positions: { name: string; description: string | null }[];
};

const statusLabels: Record<string, string> = {
  ANNOUNCED: "Announced",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
  ARCHIVED: "Archived",
};

export function ElectionCard({ election }: { election: ElectionCardData }) {
  const date =
    election.votingOpensAt && election.votingClosesAt
      ? `${formatDate(election.votingOpensAt)} – ${formatDate(election.votingClosesAt)}`
      : election.votingOpensAt
        ? `Voting opens ${formatDate(election.votingOpensAt)}`
        : "Schedule to be announced";

  return (
    <article className="election-card">
      <div className="card-topline">
        <span className="category-label">{election.category === "STUDENT" ? "Student election" : "Staff election"}</span>
        <span className={`status-pill status-${election.status.toLowerCase()}`}>
          <span className="status-dot" />
          {statusLabels[election.status] ?? "Public"}
        </span>
      </div>
      <h3><Link href={`/elections/${encodeURIComponent(election.slug)}`}>{election.name}</Link></h3>
      <p className="card-description">{election.description || "Election information and key dates will be updated here."}</p>
      <div className="card-meta">
        <span>{election.academicYear}{election.term ? ` · ${election.term}` : ""}</span>
        <span>{date}</span>
      </div>
      {election.positions.length > 0 && (
        <div className="position-tags">
          {election.positions.slice(0, 3).map((position) => (
            <span key={position.name}>{position.name}</span>
          ))}
          {election.positions.length > 3 && <span>+{election.positions.length - 3} more</span>}
        </div>
      )}
      <Link className="text-link card-link" href={`/elections/${encodeURIComponent(election.slug)}`}>
        View election details <span aria-hidden="true">→</span>
      </Link>
    </article>
  );
}

export function formatDate(date: Date | null) {
  if (!date) return "To be announced";
  return new Intl.DateTimeFormat("en-SL", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Freetown",
  }).format(date);
}
