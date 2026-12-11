import Link from "next/link";
import { PageIntro, PublicLayout } from "../components/public-site";

export default function HelpPage() {
  return <PublicLayout><PageIntro title="Help and contact" description="Guidance for voters, candidates and university election staff. Support staff should never need to see a voter's ballot selections to help with access."/>
    <section className="content-section"><div className="container content-grid"><article className="prose-panel"><p className="eyebrow">Common questions</p>
      <h2>Access and account help</h2><h3>I cannot sign in. What should I do?</h3><p>Check that you are using the university-approved email address or ID and the correct password. Use the approved recovery process if available. If access remains blocked, contact the university election office or ICT help desk.</p>
      <h3>The system says I am not eligible.</h3><p>Eligibility is determined from the approved voter roll and election rules. Contact the help desk with your university student or staff identifier through an approved support channel. Do not send passwords or ballot information.</p>
      <h3>How can I check my nomination?</h3><p>Sign in using your assigned account and open the nomination service available to your role. Only you can view or update your own nomination, subject to the election rules and review status.</p>
      <h3>Can support staff see my vote?</h3><p>No. Support workflows should not expose ballot selections. Do not include your selections in support requests.</p>
      <h3>Where are election dates and results?</h3><p>Only notices and result summaries approved for publication appear on the public election and results pages.</p>
    </article><aside className="side-panel"><p className="eyebrow">Contact the office</p><h3>University election support</h3><p>For account access, eligibility questions or accessibility assistance, contact the university election office through an official university channel.</p><p>Official contact details will be displayed here once confirmed by ETU-SL. Until then, use the university\u2019s published contact channels.</p><Link className="button button-primary" href="/sign-in">Sign in</Link></aside></div></section>
  </PublicLayout>;
}
