import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/session";
import { withRlsContext } from "@/lib/db/rls-context";
import { PublicLayout, PageIntro } from "@/app/components/public-site";

export default async function ContenderWorkspacePage() {
  const auth = await getAuthContext();
  if (!auth) redirect("/sign-in");
  if (!auth.roles.some((role) => role.code === "CONTENDER")) redirect("/dashboard");

  const now = new Date();
  const [nominations, qualifications] = await Promise.all([
    withRlsContext({ userId: auth.userId }, (tx) => tx.nomination.findMany({
      where: { applicantRef: auth.userId },
      orderBy: { updatedAt: "desc" },
      take: 20,
      select: {
        id: true, status: true, planTitle: true, planStatus: true, submittedAt: true, updatedAt: true,
        contestIdRelation: {
          select: {
            position: true,
            electionIdRelation: { select: { id: true, title: true, state: true, nominationOpen: true, nominationClose: true } },
          },
        },
        history: {
          orderBy: { at: "asc" },
          select: { fromStatus: true, toStatus: true, reason: true, at: true },
        },
      },
    })),
    withRlsContext({ userId: auth.userId }, (tx) => tx.candidatureQualification.findMany({
      where: {
        candidateUserId: auth.userId,
        qualificationStatus: "QUALIFIED",
        OR: [{ validUntil: null }, { validUntil: { gt: now } }],
      },
      orderBy: { createdAt: "desc" },
      take: 20,
      select: {
        id: true, electionId: true, contestId: true, qualificationStatus: true, validUntil: true,
        contestIdRelation: { select: { position: true, electionIdRelation: { select: { title: true, state: true, nominationOpen: true, nominationClose: true } } } },
      },
    })),
  ]);

  return <PublicLayout>
    <PageIntro title="Contender workspace" description="Review your own nomination records, qualification status and reviewer feedback." />
    <section className="content-section"><div className="container">
      <div className="prose-panel"><p className="eyebrow">Private workspace</p><h2>Your candidature</h2><p>This page shows only records attached to your university account. Contender access does not itself mean that a nomination is approved or that a candidacy has been published.</p><p><Link className="button button-outline" href="/dashboard">Return to your dashboard</Link></p></div>

      <div className="prose-panel" style={{ marginTop: 22 }}><h2>My nomination status</h2>
        {nominations.length ? <div className="contender-list">{nominations.map((nomination) => <article className="contender-card" key={nomination.id}>
          <div className="contender-card-heading"><div><p className="eyebrow">{nomination.contestIdRelation.electionIdRelation.title}</p><h3>{nomination.contestIdRelation.position}</h3></div><span className={`status-pill status-${nomination.status.toLowerCase()}`}>{nomination.status.replaceAll("_", " ")}</span></div>
          <p><strong>Nomination submitted:</strong> {nomination.submittedAt ? nomination.submittedAt.toLocaleString("en-GB") : "Not submitted"}</p>
          <p><strong>Campaign plan:</strong> {nomination.planStatus?.replaceAll("_", " ") || "Not submitted"}</p>
          {nomination.status === "NEEDS_CORRECTION" ? <p className="contender-notice">Your nomination needs correction. Review the feedback recorded below and contact the authorized election office for the approved correction procedure.</p> : null}
          {nomination.history.length ? <div className="nomination-timeline"><h4>Status history</h4>{nomination.history.map((event) => <div className="nomination-timeline-item" key={String(event.at)+event.toStatus}><span className="timeline-dot" /><div><strong>{event.toStatus.replaceAll("_", " ")}</strong><p>{event.reason}</p><p className="form-help">{event.at.toLocaleString("en-GB")}</p></div></div>)}</div> : <p className="form-help">No review history has been recorded yet.</p>}
        </article>)}</div> : <div className="empty-state"><h3>No nomination records</h3><p>You have no nomination records. A contender role is a scoped capability, not an automatic candidacy. Only an approved, current qualification for a specific contest can support nomination submission.</p></div>}
      </div>

      <div className="prose-panel" style={{ marginTop: 22 }}><h2>Current qualifications</h2>
        {qualifications.length ? <div className="contender-list">{qualifications.map((qualification) => {
          const election = qualification.contestIdRelation.electionIdRelation;
          const nominationOpen = election.state !== "CANCELLED" && election.state !== "ARCHIVED" && election.nominationOpen !== null && election.nominationClose !== null && election.nominationOpen <= now && election.nominationClose > now;
          return <article className="contender-card" key={qualification.id}><div className="contender-card-heading"><div><p className="eyebrow">{election.title}</p><h3>{qualification.contestIdRelation.position}</h3></div><span className="status-pill status-qualified">Qualified</span></div><p><strong>Qualification valid until:</strong> {qualification.validUntil ? qualification.validUntil.toLocaleDateString("en-GB") : "No expiry recorded"}</p>{nominationOpen ? <p className="contender-notice">The nomination window is open. The nomination submission form is not yet available in this build; no nomination has been submitted by viewing this page.</p> : <p className="form-help">Nomination submission is not currently open for this contest.</p>}</article>;
        })}</div> : <div className="empty-state compact"><p>No current approved candidature qualifications are recorded for your account.</p></div>}
      </div>
    </div></section>
  </PublicLayout>;
}
