import Link from "next/link";
import { PageIntro, PublicLayout } from "../components/public-site";

export default function ElectionsPage() {
  return <PublicLayout><PageIntro title="Election information" description="Find approved election notices, schedules, eligibility guidance and candidate information when they are officially published."/>
    <section className="content-section"><div className="container content-grid"><div>
      <div className="empty-state"><p className="eyebrow">Published notices</p><h2>No public election notices yet</h2><p>Approved election notices and schedules will appear here after they are published by the authorized election office. This page does not indicate whether an election is currently active.</p><Link className="button button-outline" href="/help">Ask the election office</Link></div>
      <div style={{height:22}}/><h2>How participation works</h2><div className="steps">
        <div className="step"><span className="step-num">1</span><div><h3>Review the official notice</h3><p>Check the election dates, positions, published rules and eligibility information.</p></div></div>
        <div className="step"><span className="step-num">2</span><div><h3>Sign in securely</h3><p>Use your university-approved account. Individual eligibility is confirmed through protected services, not this public page.</p></div></div>
        <div className="step"><span className="step-num">3</span><div><h3>Follow the instructions</h3><p>Read the election rules and review your ballot carefully before confirming a vote.</p></div></div>
      </div>
    </div><aside className="side-panel"><p className="eyebrow">Before voting</p><h3>Know the rules</h3><ul className="list-clean"><li><span className="list-check">✓</span><span>Confirm the approved voting window and timezone.</span></li><li><span className="list-check">✓</span><span>Use a private device and do not share your sign-in credentials.</span></li><li><span className="list-check">✓</span><span>Contact the help desk if your eligibility or access appears incorrect.</span></li></ul><p style={{marginTop:20}}>Candidate profiles and manifestos are shown only after the relevant review and publication steps are complete.</p><Link className="inline-link" href="/sign-in">Sign in to continue →</Link></aside></div></section>
  </PublicLayout>;
}
