import { Suspense } from "react";
import Link from "next/link";
import { formatDate } from "@/components/election-card";
import { PublicLayout } from "@/components/public-shell";
import { getPublishedResults } from "@/lib/elections/public-data";

async function PublishedResults() {
  const results = await getPublishedResults();

  return (
    <section className="section">
      <div className="site-container">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Official reports</span>
            <h2>Certified and published</h2>
            <p>Only results marked published for completed or archived elections are visible.</p>
          </div>
          <span className="result-count">{results.length} {results.length === 1 ? "report" : "reports"}</span>
        </div>
        {results.length > 0 ? (
          <div className="results-grid">
              {results.map((result) => {
                const tallies = [...result.tallies].sort(
                  (left, right) => left.position.displayOrder - right.position.displayOrder,
                );
                const positions = new Map<string, typeof tallies>();
                for (const tally of tallies) {
                  const positionTallies = positions.get(tally.position.name) ?? [];
                  positionTallies.push(tally);
                  positions.set(tally.position.name, positionTallies);
                }

                return (
                  <article className="result-card" key={result.id}>
                    <div className="result-card-heading">
                      <div>
                        <span className="category-label">{result.election.category === "STUDENT" ? "Student election" : "Staff election"}</span>
                        <h3>{result.election.name}</h3>
                        <p>{result.election.academicYear} · Published {formatDate(result.publishedAt)}</p>
                      </div>
                      <span className="certified-mark" aria-label="Published result">✓</span>
                    </div>
                    {[...positions.entries()].map(([positionName, positionTallies]) => (
                      <section className="tally-section" key={positionName}>
                        <h4>{positionName}</h4>
                        <ul>
                          {positionTallies.map((tally) => (
                            <li key={`${positionName}-${tally.nomination?.candidate.displayName ?? "abstentions"}`}>
                              <span className="tally-name">
                                {tally.nomination?.candidate.displayName ?? "Abstentions"}
                                {tally.isWinner && <span className="winner-tag">Winner</span>}
                              </span>
                              <span className="tally-total">
                                {tally.nomination ? tally.validVoteCount.toLocaleString("en-SL") : tally.abstentionCount.toLocaleString("en-SL")}
                                {tally.percentage !== null && <small>{tally.percentage.toString()}%</small>}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </section>
                    ))}
                    <p className="result-disclaimer">Aggregate totals only. Individual voter identities and ballot selections are never displayed here.</p>
                    <Link className="text-link" href={`/elections/${encodeURIComponent(result.election.slug)}`}>Election information <span aria-hidden="true">→</span></Link>
                  </article>
                );
              })}
          </div>
        ) : (
          <div className="empty-state">
            <span className="empty-icon" aria-hidden="true">◇</span>
            <h3>No results have been published</h3>
            <p>Results will appear after voting has closed and the authorized review and publication process is complete.</p>
            <Link className="text-link" href="/elections">Browse public elections <span aria-hidden="true">→</span></Link>
          </div>
        )}
      </div>
    </section>
  );
}

export default function ResultsPage() {
  return (
    <PublicLayout>
      <section className="page-hero">
        <div className="site-container page-hero-inner">
          <span className="eyebrow eyebrow-light">Verified outcomes</span>
          <h1>Published results</h1>
          <p>Election results are shared here after authorized review, certification, and publication.</p>
        </div>
      </section>
      <Suspense fallback={<section className="section"><div className="site-container"><p className="schedule-empty">Loading published results…</p></div></section>}>
        <PublishedResults />
      </Suspense>
    </PublicLayout>
  );
}
