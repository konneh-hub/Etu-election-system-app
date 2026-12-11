import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { ElectionCard } from "@/components/election-card";
import { PublicLayout } from "@/components/public-shell";
import { getPublicElections } from "@/lib/elections/public-data";

async function FeaturedElectionSection() {
  const elections = await getPublicElections();
  const featuredElections = elections.slice(0, 3);

  return (
    <section className="section section-elections">
      <div className="site-container">
        <div className="section-heading">
          <div>
            <span className="eyebrow">Stay informed</span>
            <h2>Public elections</h2>
            <p>Follow announcements, important dates, and the positions being decided.</p>
          </div>
          <Link className="text-link" href="/elections">View all elections <span aria-hidden="true">→</span></Link>
        </div>
        {featuredElections.length > 0 ? (
          <div className="election-grid">
            {featuredElections.map((election) => <ElectionCard key={election.slug} election={election} />)}
          </div>
        ) : (
          <div className="empty-state">
            <span className="empty-icon" aria-hidden="true">◎</span>
            <h3>No public elections yet</h3>
            <p>When an election is announced, its public information and schedule will appear here.</p>
          </div>
        )}
      </div>
    </section>
  );
}

function ElectionSectionFallback() {
  return (
    <section className="section section-elections">
      <div className="site-container">
        <div className="section-heading">
          <div><span className="eyebrow">Stay informed</span><h2>Public elections</h2></div>
        </div>
        <p className="schedule-empty">Loading official election notices…</p>
      </div>
    </section>
  );
}

export default function Home() {
  return (
    <PublicLayout>
      <section className="hero-section">
        <div className="site-container hero-grid">
          <div className="hero-copy">
            <span className="eyebrow eyebrow-light"><span className="eyebrow-mark" /> ETU election portal</span>
            <h1>Your voice.<br /><span>Your university.</span></h1>
            <p className="hero-description">
              A trusted place for Eastern Technical University students and staff to follow elections, understand the process, and take part with confidence.
            </p>
            <div className="hero-actions">
              <Link className="button button-gold" href="/elections">Explore elections <span aria-hidden="true">→</span></Link>
              <Link className="button button-glass" href="/about">How UEMS works</Link>
            </div>
            <div className="hero-caption">
              <span className="caption-line" />
              <span>Transparent processes · Secure participation</span>
            </div>
          </div>
          <div className="hero-visual" aria-label="ETU community election information">
            <div className="hero-ring ring-one" />
            <div className="hero-ring ring-two" />
            <div className="hero-crest-card">
              <span className="crest-kicker">Eastern Technical University</span>
              <div className="crest-image-frame">
                <Image src="/images/images.jpg" alt="Eastern Technical University crest" width={172} height={198} priority />
              </div>
              <strong>Choose with confidence</strong>
              <span>Every voice shapes our campus.</span>
            </div>
            <div className="hero-floating-card">
              <span className="floating-icon" aria-hidden="true">✓</span>
              <span><strong>One verified voice</strong><small>Built around fair participation</small></span>
            </div>
            <span className="hero-spark spark-one" />
            <span className="hero-spark spark-two" />
          </div>
        </div>
        <div className="hero-bottom-line" />
      </section>

      <section className="trust-strip">
        <div className="site-container trust-grid">
          <div><strong>Clear information</strong><span>Find election dates and details</span></div>
          <div><strong>Verified access</strong><span>Participation for approved accounts</span></div>
          <div><strong>Protected choices</strong><span>Ballot secrecy is a core principle</span></div>
        </div>
      </section>

      <Suspense fallback={<ElectionSectionFallback />}>
        <FeaturedElectionSection />
      </Suspense>

      <section className="process-section">
        <div className="site-container process-grid">
          <div className="process-intro">
            <span className="eyebrow eyebrow-light">A process you can trust</span>
            <h2>Made for a fair and accountable election.</h2>
            <p>UEMS brings the election journey together while protecting voter eligibility, ballot privacy, and the integrity of published results.</p>
            <Link className="button button-outline-light" href="/about">Learn about the process <span aria-hidden="true">→</span></Link>
          </div>
          <ol className="process-steps">
            <li><span>01</span><div><strong>Get informed</strong><p>Review public election details, positions, and official schedules.</p></div></li>
            <li><span>02</span><div><strong>Verify your account</strong><p>Access election actions with an approved, verified university account.</p></div></li>
            <li><span>03</span><div><strong>Participate securely</strong><p>Follow the election rules and keep your voting choices private.</p></div></li>
            <li><span>04</span><div><strong>See certified outcomes</strong><p>Public results appear only after the authorized review and publication process.</p></div></li>
          </ol>
        </div>
      </section>

      <section className="closing-section">
        <div className="site-container closing-inner">
          <div><span className="eyebrow">Be part of the future</span><h2>Stay connected to your campus.</h2></div>
          <div className="closing-actions">
            <Link className="button button-primary" href="/register">Create an account <span aria-hidden="true">→</span></Link>
            <Link className="button button-outline" href="/results">View published results</Link>
          </div>
        </div>
      </section>
    </PublicLayout>
  );
}
