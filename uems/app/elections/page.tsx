import { Suspense } from "react";
import { ElectionCard } from "@/components/election-card";
import { PublicLayout } from "@/components/public-shell";
import { getPublicElections } from "@/lib/elections/public-data";

async function ElectionListing() {
  const elections = await getPublicElections();

  return (
    <section className="section">
      <div className="site-container">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Election noticeboard</span>
            <h2>Explore elections</h2>
            <p>Only announced, active, completed, or archived elections are shown publicly.</p>
          </div>
          <span className="result-count">{elections.length} {elections.length === 1 ? "election" : "elections"}</span>
        </div>
        {elections.length > 0 ? (
          <div className="election-grid">
            {elections.map((election) => <ElectionCard key={election.slug} election={election} />)}
          </div>
        ) : (
          <div className="empty-state">
            <span className="empty-icon" aria-hidden="true">◎</span>
            <h3>No public elections to show</h3>
            <p>Election notices will appear here once they have been officially announced.</p>
          </div>
        )}
      </div>
    </section>
  );
}

export default function ElectionsPage() {
  return (
    <PublicLayout>
      <section className="page-hero">
        <div className="site-container page-hero-inner">
          <span className="eyebrow eyebrow-light">University election information</span>
          <h1>Public elections</h1>
          <p>Official announcements, schedules, and position information for ETU elections.</p>
        </div>
      </section>
      <Suspense fallback={<section className="section"><div className="site-container"><p className="schedule-empty">Loading official election notices…</p></div></section>}>
        <ElectionListing />
      </Suspense>
    </PublicLayout>
  );
}
