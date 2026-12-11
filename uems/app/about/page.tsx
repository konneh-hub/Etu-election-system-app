import Link from "next/link";
import { PublicLayout } from "@/components/public-shell";

const principles = [
  {
    number: "01",
    title: "Eligibility comes first",
    description: "Account access and election participation are reserved for approved, verified members of the university community.",
  },
  {
    number: "02",
    title: "The ballot stays private",
    description: "Public information and participation confirmation are kept separate from individual ballot selections.",
  },
  {
    number: "03",
    title: "Results follow review",
    description: "Candidate totals are not displayed live. Public reports are released only after the authorized results process.",
  },
  {
    number: "04",
    title: "Important actions are accountable",
    description: "Election workflows use assigned roles, scoped permissions, and a recorded history for sensitive decisions.",
  },
];

export default function AboutPage() {
  return (
    <PublicLayout>
      <section className="page-hero">
        <div className="site-container page-hero-inner">
          <span className="eyebrow eyebrow-light">About UEMS</span>
          <h1>A trusted process for campus elections.</h1>
          <p>The University Election Management System helps ETU manage elections with clear information, controlled participation, and accountable outcomes.</p>
        </div>
      </section>
      <section className="section">
        <div className="site-container about-intro">
          <div>
            <span className="eyebrow">The platform</span>
            <h2>One clear journey, from announcement to publication.</h2>
          </div>
          <p>UEMS supports student and designated staff elections through public notices and authenticated workspaces. It helps authorized university teams manage eligibility, nominations, voting windows, complaints, and results while keeping voter choices private.</p>
        </div>
      </section>
      <section className="principles-section">
        <div className="site-container">
          <div className="section-heading">
            <div><span className="eyebrow">Our commitments</span><h2>Principles built into the process</h2></div>
          </div>
          <div className="principle-grid">
            {principles.map((principle) => (
              <article className="principle-card" key={principle.number}>
                <span>{principle.number}</span>
                <h3>{principle.title}</h3>
                <p>{principle.description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
      <section className="closing-section">
        <div className="site-container closing-inner">
          <div><span className="eyebrow">Ready to participate?</span><h2>Start with your verified account.</h2></div>
          <div className="closing-actions">
            <Link className="button button-primary" href="/register">Create an account <span aria-hidden="true">→</span></Link>
            <Link className="button button-outline" href="/elections">Explore elections</Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
