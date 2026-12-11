import Link from "next/link";
import { PublicLayout } from "./components/public-site";

const features = [
  { icon: "01", title: "Clear election procedures", text: "Election schedules, eligibility requirements and approved notices are presented in one accessible place." },
  { icon: "02", title: "Candidate information", text: "Review candidate profiles and manifestos only after the election committee has approved publication." },
  { icon: "03", title: "Privacy and accountability", text: "Role-based access and recorded administrative decisions support a process that can be reviewed." },
];

export default function HomePage() {
  return <PublicLayout>
    <section className="hero">
      <div className="container hero-grid">
        <div className="hero-copy">
          <p className="eyebrow">Eastern Technical University of Sierra Leone</p>
          <h1>University elections, managed with <span>trust and clarity.</span></h1>
          <p className="lead">The University Election Management System (UEMS) provides a central place for election notices, approved candidate information, voting guidance and published results.</p>
          <div className="hero-actions"><Link className="button button-primary" href="/elections">View election information <span aria-hidden="true">→</span></Link><Link className="button button-outline" href="/about">How UEMS works</Link></div>
          <div className="trust-note"><span className="trust-icon" aria-hidden="true">✓</span><span>Official election information is published through approved university procedures. Sign-in is required for protected voter and staff services.</span></div>
        </div>
        <aside className="hero-panel" aria-label="Election process overview">
          <div className="panel-kicker">A CONTROLLED ELECTION LIFECYCLE</div>
          <div className="workflow-list">
            <div className="workflow-row"><span className="workflow-number">01</span><div><strong>Prepare</strong><small>Configure rules, positions and eligibility</small></div></div>
            <div className="workflow-row"><span className="workflow-number">02</span><div><strong>Review and approve</strong><small>Validate the setup and nominations</small></div></div>
            <div className="workflow-row"><span className="workflow-number">03</span><div><strong>Participate</strong><small>Eligible users follow the approved voting process</small></div></div>
            <div className="workflow-row"><span className="workflow-number">04</span><div><strong>Certify and publish</strong><small>Release results after authorized review</small></div></div>
          </div>
        </aside>
      </div>
    </section>
    <section className="section"><div className="container">
      <div className="section-heading"><div><p className="eyebrow">Designed around the process</p><h2>Information people need, when they need it</h2><p>Public pages provide clear guidance without exposing private voter records or ballot information.</p></div></div>
      <div className="cards">{features.map(item=><article className="info-card" key={item.title}><div className="card-icon" aria-hidden="true">{item.icon}</div><h3>{item.title}</h3><p>{item.text}</p><Link className="inline-link" href={item.title==="Candidate information"?"/elections":item.title==="Privacy and accountability"?"/about":"/help"}>Learn more <span aria-hidden="true">→</span></Link></article>)}</div>
    </div></section>
    <section className="notice-band"><div className="container notice-inner"><div><h2 style={{fontSize:"1.55rem",marginBottom:8}}>Are you an eligible voter or an authorized election official?</h2><p>Sign in with your university-approved account to access the services assigned to your role. Public pages do not confirm individual voter eligibility.</p></div><Link className="button button-primary" href="/sign-in">Go to sign in <span aria-hidden="true">→</span></Link></div></section>
  </PublicLayout>;
}
