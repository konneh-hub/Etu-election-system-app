import { PageIntro, PublicLayout } from "../components/public-site";

export default function ResultsPage() {
  return <PublicLayout><PageIntro title="Published election results" description="View result summaries only after the required validation, certification and publication approvals have been completed."/>
    <section className="content-section"><div className="container">
      <div className="empty-state"><p className="eyebrow">Official publication record</p><h2>No certified results published</h2><p>There are no certified results available for public display at this time. Result summaries will be added here by the authorized election office after publication approval.</p><p>UEMS does not publish unverified totals or individual ballot selections. Where a published result is corrected, the new version should be recorded without silently overwriting the earlier published version.</p></div>
      <div style={{marginTop:24}} className="cards"><article className="info-card"><div className="card-icon" aria-hidden="true">✓</div><h3>Validated</h3><p>Result totals are checked against accepted ballots and reconciliation evidence.</p></article><article className="info-card"><div className="card-icon" aria-hidden="true">▤</div><h3>Certified</h3><p>Authorized reviewers record certification before the result is released.</p></article><article className="info-card"><div className="card-icon" aria-hidden="true">↗</div><h3>Versioned</h3><p>Published corrections preserve a visible version history and approval record.</p></article></div>
    </div></section>
  </PublicLayout>;
}
