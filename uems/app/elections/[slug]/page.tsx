import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { formatDate } from "@/components/election-card";
import { PublicLayout } from "@/components/public-shell";
import { getPublicElection } from "@/lib/elections/public-data";

const publicStatusNames: Record<string, string> = {
  ANNOUNCED: "Announced",
  IN_PROGRESS: "In progress",
  COMPLETED: "Completed",
  ARCHIVED: "Archived",
};

async function ElectionDetailContent({
  params,
}: Pick<PageProps<"/elections/[slug]">, "params">) {
  const { slug } = await params;
  const election = await getPublicElection(slug);
  if (!election) notFound();

  const schedule = [
    ["Nominations open", election.nominationOpensAt],
    ["Nominations close", election.nominationClosesAt],
    ["Campaign opens", election.campaignOpensAt],
    ["Campaign closes", election.campaignClosesAt],
    ["Silent period begins", election.silentPeriodStartsAt],
    ["Voting opens", election.votingOpensAt],
    ["Voting closes", election.votingClosesAt],
    ["Complaints close", election.complaintsCloseAt],
  ].filter((item): item is [string, Date] => item[1] !== null);

  return (
    <PublicLayout>
      <section className="page-hero detail-hero">
        <div className="site-container page-hero-inner">
          <Link className="back-link" href="/elections">← All elections</Link>
          <div className="detail-eyebrow-row">
            <span className="eyebrow eyebrow-light">{election.category === "STUDENT" ? "Student election" : "Staff election"}</span>
            <span className="status-pill status-on-dark"><span className="status-dot" />{publicStatusNames[election.status] ?? "Public"}</span>
          </div>
          <h1>{election.name}</h1>
          <p>{election.description || "Official election information and key dates."}</p>
          <span className="detail-academic-year">{election.academicYear}{election.term ? ` · ${election.term}` : ""}</span>
        </div>
      </section>
      <section className="section">
        <div className="site-container detail-grid">
          <div className="detail-main">
            <span className="eyebrow">About this election</span>
            <h2>Positions being decided</h2>
            <p className="detail-lead">These are the official positions published for this election. Candidate lists and results are shown only when they are approved for public release.</p>
            {election.positions.length > 0 ? (
              <div className="position-list">
                {election.positions.map((position) => (
                  <article className="position-row" key={position.name}>
                    <span className="position-index" aria-hidden="true">✦</span>
                    <div><h3>{position.name}</h3>{position.description && <p>{position.description}</p>}</div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="empty-state empty-state-small"><h3>Positions will be announced</h3><p>Official position details will be published by the election team.</p></div>
            )}
          </div>
          <aside className="schedule-card">
            <span className="eyebrow">Key dates</span>
            <h2>Election schedule</h2>
            {schedule.length > 0 ? (
              <dl className="schedule-list">
                {schedule.map(([label, date]) => (
                  <div className="schedule-item" key={label}>
                    <dt>{label}</dt>
                    <dd>{formatDate(date)}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="schedule-empty">The schedule has not been published yet.</p>
            )}
            <div className="schedule-note">
              <span aria-hidden="true">i</span>
              <p>All dates are shown in Sierra Leone time. Check this page for official updates.</p>
            </div>
          </aside>
        </div>
      </section>
    </PublicLayout>
  );
}

export default function ElectionDetailPage({
  params,
}: PageProps<"/elections/[slug]">) {
  return (
    <Suspense fallback={
      <PublicLayout>
        <section className="page-hero">
          <div className="site-container page-hero-inner">
            <span className="eyebrow eyebrow-light">Official ETU election</span>
            <h1>Loading election details</h1>
          </div>
        </section>
        <section className="section"><div className="site-container"><p className="schedule-empty">Loading the official schedule and positions…</p></div></section>
      </PublicLayout>
    }>
      <ElectionDetailContent params={params} />
    </Suspense>
  );
}
