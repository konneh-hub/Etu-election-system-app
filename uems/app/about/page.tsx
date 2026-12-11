import Link from "next/link";
import { PageIntro, PublicLayout } from "../components/public-site";

export default function AboutPage() {
  return <PublicLayout><PageIntro title="About UEMS" description="A university election information and administration platform designed to support fair procedures, private ballots and accountable decisions."/>
    <section className="content-section"><div className="container content-grid"><article className="prose-panel">
      <p className="eyebrow">Purpose and scope</p><h2>Supporting university-approved elections</h2>
      <p>UEMS is designed to support election planning and administration for university-approved student union, departmental, faculty and other campus elections. The university and its election committee remain responsible for election rules, eligibility decisions, dispute resolution and final approval.</p>
      <h3>What the platform supports</h3><ul className="list-clean"><li><span className="list-check">✓</span><span>Election setup, schedules, positions and eligibility scopes.</span></li><li><span className="list-check">✓</span><span>Candidate nominations, review decisions and approved public profiles.</span></li><li><span className="list-check">✓</span><span>Controlled voting workflows for eligible, authenticated users.</span></li><li><span className="list-check">✓</span><span>Results validation, certification, publication and audit evidence.</span></li></ul>
      <h3>Privacy is a system requirement</h3><p>Voter participation records must be kept separate from ballot selections. Public pages do not expose individual ballot choices, protected voter-roll data, internal review notes or administrative audit details.</p>
    </article><aside className="side-panel"><p className="eyebrow">Guiding principles</p><h3>Neutral by design</h3><p>Public information should be factual and impartial. Candidate profiles and election results appear publicly only when approved for publication.</p><h3>Access by role</h3><p>Voters, candidates, election staff, committee members, observers and support staff receive access according to their assigned permissions.</p><h3>Accessible to users</h3><p>The interface is designed for mobile and desktop browsers, keyboard access, readable contrast and clear language.</p><Link className="button button-primary" href="/help">Get help</Link></aside></div></section>
  </PublicLayout>;
}
