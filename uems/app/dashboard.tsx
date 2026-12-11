"use client";

import Image from "next/image";
import { useState } from "react";

type Section =
  | "Overview"
  | "Elections"
  | "Voter roll"
  | "Nominations"
  | "Approvals"
  | "Results"
  | "Audit trail";

type IconName =
  | "overview"
  | "elections"
  | "voters"
  | "nominations"
  | "approvals"
  | "results"
  | "audit"
  | "shield"
  | "calendar"
  | "arrow"
  | "check"
  | "clock"
  | "lock"
  | "menu";

const sections: { label: Section; icon: IconName }[] = [
  { label: "Overview", icon: "overview" },
  { label: "Elections", icon: "elections" },
  { label: "Voter roll", icon: "voters" },
  { label: "Nominations", icon: "nominations" },
  { label: "Approvals", icon: "approvals" },
  { label: "Results", icon: "results" },
  { label: "Audit trail", icon: "audit" },
];

const sectionDetails: Record<
  Exclude<Section, "Overview">,
  { subtitle: string; steps: { title: string; description: string }[]; note: string }
> = {
  Elections: {
    subtitle:
      "Set up election details, contests, eligibility scope, and key dates before submitting a configuration for approval.",
    steps: [
      { title: "Election details", description: "Define the election name, type, timezone, and eligible population." },
      { title: "Contests and positions", description: "Set positions, ballot instructions, and selection limits." },
      { title: "Schedule", description: "Configure nomination, voting, and result-publication windows." },
      { title: "Submit for approval", description: "Validate the configuration and send it to the designated committee." },
    ],
    note: "Election configuration and state changes must be approved and recorded. The workspace preview cannot create or change elections.",
  },
  "Voter roll": {
    subtitle:
      "Prepare and reconcile the eligible-voter list with clear validation and approval steps.",
    steps: [
      { title: "Import source file", description: "Use the university-approved source and a restricted data-steward workflow." },
      { title: "Validate records", description: "Review duplicates, missing fields, and eligibility exceptions before import." },
      { title: "Reconcile totals", description: "Compare the proposed roll against its source and record a reconciliation report." },
      { title: "Approve and lock", description: "Record approval before voting opens; log any permitted later changes." },
    ],
    note: "Voter-roll access should be limited and exports logged. Voter eligibility records must not expose ballot selections.",
  },
  Nominations: {
    subtitle:
      "Support candidate submissions, review decisions, corrections, and publication of approved profiles.",
    steps: [
      { title: "Receive submission", description: "Collect a candidate's profile, manifesto, and required supporting documents." },
      { title: "Review eligibility", description: "Check the nomination against the approved election and contest rules." },
      { title: "Record a decision", description: "Approve, reject, or request corrections with a reason and review history." },
      { title: "Publish approved profiles", description: "Show only approved candidate information to eligible voters." },
    ],
    note: "Candidates can manage only their own submissions. Reviewers should not edit candidate content on their behalf.",
  },
  Approvals: {
    subtitle:
      "Keep high-impact election decisions attributable, reviewable, and separate from the person who prepared them.",
    steps: [
      { title: "Election configuration", description: "Review scope, contest rules, schedule, and validation findings." },
      { title: "Voter roll and nominations", description: "Review the reconciliation report and candidate decisions as assigned." },
      { title: "Opening and closure", description: "Authorize election state changes only through the approved procedure." },
      { title: "Results certification", description: "Validate the count, record certification, then publish the approved version." },
    ],
    note: "Approvals and returns require a recorded reason. Final approver assignments and four-eyes controls require university approval.",
  },
  Results: {
    subtitle:
      "Preview validated result versions, preserve corrections as history, and publish only after authorized certification.",
    steps: [
      { title: "Count validation", description: "Check totals and reconciliation evidence using the approved counting method." },
      { title: "Committee review", description: "Present a results preview to authorized approvers before publication." },
      { title: "Certify", description: "Record the certifying authority, decision, and timestamp." },
      { title: "Publish version", description: "Publish the approved result and preserve prior versions if corrected." },
    ],
    note: "This workspace never displays identifiable ballot choices. No result data is available in this preview.",
  },
  "Audit trail": {
    subtitle:
      "Give authorized reviewers a read-only view of procedural evidence, state changes, and version history.",
    steps: [
      { title: "Filter events", description: "Review authorized activity by election, actor, action, date, and outcome." },
      { title: "Verify change history", description: "Inspect configuration versions and recorded approval decisions." },
      { title: "Review evidence", description: "Access privacy-preserving reports and procedure evidence within assigned scope." },
      { title: "Export with controls", description: "Restrict and record exports according to the approved audit policy." },
    ],
    note: "Auditor access is read-only and scoped. Audit reports must exclude ballot choices, passwords, and activation tokens.",
  },
};

function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.8,
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true as const,
  };

  const paths: Record<IconName, React.ReactNode> = {
    overview: <><rect x="3.5" y="3.5" width="7" height="7" rx="1.5" /><rect x="13.5" y="3.5" width="7" height="4" rx="1.5" /><rect x="13.5" y="10.5" width="7" height="10" rx="1.5" /><rect x="3.5" y="13.5" width="7" height="7" rx="1.5" /></>,
    elections: <><path d="M7 3.75h7l4 4v12.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 6 20.25v-15A1.5 1.5 0 0 1 7.5 3.75Z" /><path d="M14 4v4h4M9 13h6M9 17h6" /></>,
    voters: <><circle cx="9" cy="8" r="3" /><path d="M3.5 20v-1.5A4.5 4.5 0 0 1 8 14h2a4.5 4.5 0 0 1 4.5 4.5V20M16 5.5a3 3 0 0 1 0 5.8M17 14h.5a4 4 0 0 1 4 4v2" /></>,
    nominations: <><path d="m12 3 2.15 5.35L20 10.5l-5.85 2.15L12 18l-2.15-5.35L4 10.5l5.85-2.15L12 3Z" /><path d="m19 15 1.1 2.4L22.5 18.5l-2.4 1.1L19 22l-1.1-2.4-2.4-1.1 2.4-1.1L19 15Z" /></>,
    approvals: <><path d="m5 12.5 4.2 4.2L19.5 6.5" /><circle cx="12" cy="12" r="9" /></>,
    results: <><path d="M4 19.5h16M6.5 16V11M12 16V5M17.5 16V8" /><path d="m5.5 8 5-3 5 2 3-3" /></>,
    audit: <><path d="M4 4.5h16v15H4z" /><path d="M8 8.5h8M8 12h8M8 15.5h5" /><path d="m16.5 17 1.5 1.5 3-3" /></>,
    shield: <><path d="M12 3 20 6v5c0 5-3.4 8.2-8 10-4.6-1.8-8-5-8-10V6l8-3Z" /><path d="m9 12 2 2 4-4" /></>,
    calendar: <><rect x="3.5" y="5" width="17" height="16" rx="2" /><path d="M7.5 3v4M16.5 3v4M3.5 10h17" /></>,
    arrow: <><path d="M5 12h14M13 6l6 6-6 6" /></>,
    check: <path d="m5 12.5 4.2 4.2L19.5 6.5" />,
    clock: <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3.5 2" /></>,
    lock: <><rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 1 1 8 0v3M12 14v3" /></>,
    menu: <><path d="M4 6h16M4 12h16M4 18h16" /></>,
  };

  return <svg {...common}>{paths[name]}</svg>;
}

function Dashboard() {
  const [activeSection, setActiveSection] = useState<Section>("Overview");
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  const selectSection = (section: Section) => {
    setActiveSection(section);
    setMobileNavOpen(false);
  };

  return (
    <main className="app-shell">
      <aside className={`sidebar${mobileNavOpen ? " sidebar-open" : ""}`}>
        <div className="brand">
          <div className="brand-mark">
            <Image src="/etu.jpg" alt="ETU-SL crest" width={48} height={48} priority />
          </div>
          <div>
            <p className="brand-name">UEMS</p>
            <p className="brand-subtitle">ETU-SL · ELECTIONS</p>
          </div>
        </div>

        <div className="sidebar-rule" />
        <p className="nav-label">WORKSPACE</p>
        <nav className="primary-nav" aria-label="Main navigation">
          {sections.map(({ label, icon }) => (
            <button
              className={`nav-item${activeSection === label ? " nav-item-active" : ""}`}
              key={label}
              onClick={() => selectSection(label)}
              aria-current={activeSection === label ? "page" : undefined}
            >
              <Icon name={icon} size={18} />
              <span>{label}</span>
              {label === "Approvals" && <span className="nav-dot" aria-label="Pending approvals" />}
            </button>
          ))}
        </nav>

        <div className="sidebar-spacer" />
        <div className="privacy-card">
          <div className="privacy-icon"><Icon name="lock" size={17} /></div>
          <p className="privacy-title">Your ballot stays private</p>
          <p className="privacy-copy">Participation records are kept separate from ballot choices.</p>
        </div>
        <div className="sidebar-footer">
          <div className="status-indicator" />
          <span>Preview environment</span>
        </div>
      </aside>

      <div className="workspace">
        <header className="topbar">
          <button
            className="mobile-menu"
            aria-label={mobileNavOpen ? "Close navigation" : "Open navigation"}
            aria-expanded={mobileNavOpen}
            onClick={() => setMobileNavOpen(!mobileNavOpen)}
          >
            <Icon name="menu" />
          </button>
          <div className="breadcrumbs"><span>UEMS</span><span className="breadcrumb-divider">/</span><strong>{activeSection}</strong></div>
          <div className="topbar-right">
            <span className="preview-pill"><span /> PREVIEW</span>
            <div className="topbar-divider" />
            <div className="user-profile">
              <div className="avatar">EA</div>
              <div className="user-meta"><strong>Election office</strong><span>Administrator workspace</span></div>
            </div>
          </div>
        </header>

        <div className="preview-notice" role="status">
          <Icon name="shield" size={17} />
          <p><strong>Interface preview.</strong> No live election records or voting services are connected. All actions shown are illustrative.</p>
        </div>

        <div className="page-content">
          {activeSection === "Overview" ? (
            <Overview onNavigate={selectSection} />
          ) : (
            <ModulePreview section={activeSection} />
          )}
          <footer className="page-footer">
            <span>ETU-SL · University Election Management System</span>
            <span>Built for transparent, accessible elections</span>
          </footer>
        </div>
      </div>
      {mobileNavOpen && <button className="nav-backdrop" aria-label="Close navigation" onClick={() => setMobileNavOpen(false)} />}
    </main>
  );
}

function Overview({ onNavigate }: { onNavigate: (section: Section) => void }) {
  return (
    <>
      <section className="welcome-row">
        <div>
          <p className="eyebrow">ELECTION OPERATIONS</p>
          <h1>Election workspace</h1>
          <p className="welcome-copy">A clear view of the work behind a fair and trusted university election.</p>
        </div>
        <div className="date-chip"><Icon name="calendar" size={17} /><span>ETU-SL · Sierra Leone</span></div>
      </section>

      <section className="hero-card">
        <div className="hero-copy">
          <div className="hero-kicker"><span className="hero-kicker-dot" /> BUILT AROUND TRUST</div>
          <h2>Manage every stage.<br />Protect every vote.</h2>
          <p>Coordinate election setup, eligibility, nominations, approvals, and results—with privacy and accountability at every step.</p>
          <button className="hero-link" onClick={() => onNavigate("Elections")}>
            Explore election workflow <Icon name="arrow" size={17} />
          </button>
        </div>
        <div className="workflow-art" aria-label="Election workflow: configure, approve, vote, certify">
          <div className="workflow-orbit orbit-one" />
          <div className="workflow-orbit orbit-two" />
          <div className="workflow-center"><Icon name="shield" size={30} /></div>
          <div className="workflow-step step-configure"><span>01</span><strong>Configure</strong></div>
          <div className="workflow-step step-approve"><span>02</span><strong>Approve</strong></div>
          <div className="workflow-step step-vote"><span>03</span><strong>Vote</strong></div>
          <div className="workflow-step step-certify"><span>04</span><strong>Certify</strong></div>
        </div>
        <div className="hero-watermark">ETU</div>
      </section>

      <section className="overview-grid">
        <div className="overview-main">
          <div className="section-heading">
            <div><p className="eyebrow">THE PROCESS</p><h2>Election lifecycle</h2></div>
            <span className="blue-tag">WORKFLOW OVERVIEW</span>
          </div>
          <div className="lifecycle-grid">
            <LifecycleCard number="01" title="Configure" detail="Set contests, eligibility, and dates." icon="elections" onClick={() => onNavigate("Elections")} />
            <LifecycleCard number="02" title="Review" detail="Validate nominations and voter roll." icon="approvals" onClick={() => onNavigate("Approvals")} />
            <LifecycleCard number="03" title="Conduct" detail="Open voting with a private ballot." icon="voters" onClick={() => onNavigate("Voter roll")} />
            <LifecycleCard number="04" title="Certify" detail="Validate, approve, and publish results." icon="results" onClick={() => onNavigate("Results")} />
          </div>

          <div className="section-heading readiness-heading">
            <div><p className="eyebrow">BEFORE GO-LIVE</p><h2>Readiness checklist</h2></div>
            <span className="muted-label">Required setup</span>
          </div>
          <div className="readiness-card">
            <div className="readiness-intro">
              <div className="readiness-icon"><Icon name="check" size={20} /></div>
              <div><strong>Build confidence before election day</strong><p>Confirm the essentials with the university and election committee.</p></div>
            </div>
            <div className="readiness-items">
              <ReadinessItem title="Identity provider confirmed" />
              <ReadinessItem title="Voter eligibility source agreed" />
              <ReadinessItem title="Election rules and dates approved" />
              <ReadinessItem title="Ballot privacy and recovery tested" />
            </div>
            <p className="readiness-footnote"><Icon name="clock" size={15} /> Checklist status appears when a live workspace is connected.</p>
          </div>
        </div>

        <aside className="overview-aside">
          <div className="integrity-card">
            <div className="integrity-heading"><div className="integrity-icon"><Icon name="shield" size={19} /></div><span>DESIGNED FOR INTEGRITY</span></div>
            <h3>Privacy is built into the process.</h3>
            <p>The system design keeps participation records separate from ballot selections, so routine election workflows do not reveal how someone voted.</p>
            <div className="integrity-points">
              <div><Icon name="check" size={16} /><span>Role-scoped access</span></div>
              <div><Icon name="check" size={16} /><span>Traceable approvals</span></div>
              <div><Icon name="check" size={16} /><span>Versioned results</span></div>
            </div>
            <button className="text-link" onClick={() => onNavigate("Audit trail")}>Explore audit safeguards <Icon name="arrow" size={16} /></button>
          </div>

          <div className="notice-card">
            <div className="notice-card-top"><span className="notice-icon"><Icon name="calendar" size={17} /></span><span className="notice-label">ELECTION SCHEDULE</span></div>
            <h3>No dates configured</h3>
            <p>Official election dates and notices will appear here once they are approved and published.</p>
            <button className="notice-action" onClick={() => onNavigate("Elections")}>View election setup <Icon name="arrow" size={15} /></button>
          </div>

          <div className="support-strip">
            <div className="support-mark">?</div>
            <div><strong>Need help?</strong><p>Contact your university election office.</p></div>
            <Icon name="arrow" size={16} />
          </div>
        </aside>
      </section>
    </>
  );
}

function LifecycleCard({
  number,
  title,
  detail,
  icon,
  onClick,
}: {
  number: string;
  title: string;
  detail: string;
  icon: IconName;
  onClick: () => void;
}) {
  return (
    <button className="lifecycle-card" onClick={onClick}>
      <div className="lifecycle-top"><span className="lifecycle-number">{number}</span><span className="lifecycle-icon"><Icon name={icon} size={19} /></span></div>
      <strong>{title}</strong><p>{detail}</p>
      <span className="lifecycle-arrow"><Icon name="arrow" size={16} /></span>
    </button>
  );
}

function ReadinessItem({ title }: { title: string }) {
  return <div className="readiness-item"><span className="empty-checkbox" /><span>{title}</span><span className="pending-label">PENDING</span></div>;
}

function ModulePreview({ section }: { section: Exclude<Section, "Overview"> }) {
  const details = sectionDetails[section];

  return (
    <section className="module-page">
      <div className="welcome-row">
        <div>
          <p className="eyebrow">ELECTION OPERATIONS / {section.toUpperCase()}</p>
          <h1>{section}</h1>
          <p className="welcome-copy">{details.subtitle}</p>
        </div>
        <span className="not-connected-pill"><span /> NOT CONNECTED</span>
      </div>
      <div className="module-empty-state">
        <div className="module-shield"><Icon name={section === "Audit trail" ? "audit" : "shield"} size={27} /></div>
        <p className="eyebrow">WORKSPACE PREVIEW</p>
        <h2>No live {section.toLowerCase()} data</h2>
        <p>Connect the approved identity, election, and data services to use this module. This preview does not store or process election information.</p>
      </div>
      <div className="module-section-heading"><div><p className="eyebrow">DOCUMENTED WORKFLOW</p><h2>How this module should work</h2></div><span className="blue-tag">DESIGN REFERENCE</span></div>
      <div className="module-steps">
        {details.steps.map((step, index) => (
          <article className="module-step" key={step.title}>
            <span className="module-step-number">{String(index + 1).padStart(2, "0")}</span>
            <div><h3>{step.title}</h3><p>{step.description}</p></div>
            <Icon name={index === details.steps.length - 1 ? "lock" : "arrow"} size={17} />
          </article>
        ))}
      </div>
      <div className="module-policy-note"><Icon name="shield" size={19} /><p>{details.note}</p></div>
    </section>
  );
}

export default Dashboard;
