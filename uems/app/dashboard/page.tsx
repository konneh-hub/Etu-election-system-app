import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getAuthContext } from "@/lib/auth/session";
import { hasGlobalPermission } from "@/lib/auth/authorization";
import { withRlsContext } from "@/lib/db/rls-context";
import { PublicLayout, PageIntro } from "@/app/components/public-site";
import { SignOutButton } from "@/app/components/auth-actions";

const publicStates = ["SCHEDULED", "OPEN", "CLOSED", "PUBLISHED"] as const;

function Metric({ label, value, description }: { label: string; value: number | string; description: string }) {
  return <article className="dashboard-metric"><p className="dashboard-metric-label">{label}</p><p className="dashboard-metric-value">{value}</p><p className="dashboard-metric-description">{description}</p></article>;
}

export default async function DashboardPage() {
  const auth = await getAuthContext();
  if (!auth) redirect("/sign-in");

  const now = new Date();
  const isVoter = auth.roles.some((role) => role.code === "VOTER");
  const isContender = auth.roles.some((role) => role.code === "CONTENDER");

  const globalElectionAccess = hasGlobalPermission(auth, "election.monitor");
  const electionScopeIds = [...new Set(auth.roles.filter((role) => role.scopeType === "ELECTION" && role.scopeId &&
    role.permissions.some((permission) => ["election.create", "election.configure", "election.monitor", "election.approve", "election.open", "election.close", "voter_roll.manage", "nomination.review", "results.prepare", "results.approve", "results.publish", "reports.read"].includes(permission))).map((role) => role.scopeId as string))];

  const electionWhere = globalElectionAccess
    ? {}
    : { OR: [{ state: { in: [...publicStates] } }, ...(electionScopeIds.length ? [{ id: { in: electionScopeIds } }] : [])] };
  const openElectionWhere = { ...electionWhere, state: "OPEN" as const, votingOpen: { lte: now }, votingClose: { gt: now } };
  const upcomingElectionWhere = { ...electionWhere, state: { notIn: ["CANCELLED", "ARCHIVED"] as const }, votingOpen: { gt: now } };

  const canReviewApprovals = auth.roles.some((role) => role.permissions.some((permission) => ["election.approve", "results.approve", "results.publish"].includes(permission)) && (role.scopeType === "GLOBAL" || role.scopeType === "ELECTION" && Boolean(role.scopeId)));

  const [elections, availableElectionCount, openCount, upcomingCount, eligibleContestCount, eligibleRows, myNominations, notifications, pendingApprovals, accessRequests] = await Promise.all([
    prisma.election.findMany({
      where: electionWhere,
      orderBy: [{ votingOpen: "asc" }, { createdAt: "desc" }],
      take: 8,
      select: { id: true, title: true, type: true, state: true, votingOpen: true, votingClose: true, nominationOpen: true, nominationClose: true },
    }),
    prisma.election.count({ where: electionWhere }),
    prisma.election.count({ where: openElectionWhere }),
    prisma.election.count({ where: upcomingElectionWhere }),
    withRlsContext({ userId: auth.userId }, (tx) => tx.voterEligibility.count({ where: { voterRef: auth.userId, status: "ACTIVE" } })),
    withRlsContext({ userId: auth.userId }, (tx) => tx.voterEligibility.findMany({
      where: { voterRef: auth.userId, status: "ACTIVE" }, orderBy: { createdAt: "desc" }, take: 200,
      select: { contestId: true, contestRelation: { select: { position: true, electionIdRelation: { select: { id: true, title: true, state: true, timezone: true, votingOpen: true, votingClose: true } } } } },
    })),
    isContender ? withRlsContext({ userId: auth.userId }, (tx) => tx.nomination.findMany({
      where: { applicantRef: auth.userId },
      orderBy: { updatedAt: "desc" },
      take: 5,
      select: { id: true, status: true, planStatus: true, updatedAt: true, contestIdRelation: { select: { position: true, electionIdRelation: { select: { title: true, state: true } } } } },
    })) : Promise.resolve([]),
    withRlsContext({ userId: auth.userId }, (tx) => tx.notification.findMany({
      where: { recipientRef: auth.userId },
      orderBy: { at: "desc" },
      take: 5,
      select: { id: true, template: true, deliveryStatus: true, at: true },
    })),
    canReviewApprovals
      ? prisma.approval.count({ where: { decision: "PENDING", ...(auth.roles.some((role) => role.scopeType === "GLOBAL" && role.permissions.some((permission) => ["election.approve", "results.approve", "results.publish"].includes(permission))) ? {} : { electionId: { in: electionScopeIds } }) } })
      : Promise.resolve(0),
    prisma.registrationRequest.count({ where: { linkedUserId: auth.userId, status: { in: ["PENDING_REVIEW", "CHANGES_REQUESTED"] } } }),
  ]);

  const voterElectionMap = new Map<string, { id: string; title: string; state: string; timezone: string; votingOpen: Date; votingClose: Date; positions: Set<string> }>();
  for (const row of eligibleRows) {
    const election = row.contestRelation.electionIdRelation;
    if (!["SCHEDULED", "OPEN", "CLOSED", "PUBLISHED"].includes(election.state)) continue;
    const entry = voterElectionMap.get(election.id) ?? { id: election.id, title: election.title, state: election.state, timezone: election.timezone, votingOpen: election.votingOpen, votingClose: election.votingClose, positions: new Set<string>() };
    entry.positions.add(row.contestRelation.position);
    voterElectionMap.set(election.id, entry);
  }
  const voterElections = [...voterElectionMap.values()].sort((a, b) => a.votingOpen.getTime() - b.votingOpen.getTime());
  const formatElectionTime = (date: Date, timezone: string) => {
    try { return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: timezone }).format(date); }
    catch { return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" }).format(date) + " UTC"; }
  };

  const canManageAccounts = hasGlobalPermission(auth, "account.manage");
  const canReviewRequests = hasGlobalPermission(auth, "registration.review");
  const canManageElection = auth.roles.some((role) =>
    (role.scopeType === "GLOBAL" || role.scopeType === "ELECTION" && Boolean(role.scopeId)) &&
    role.permissions.some((permission) => ["election.create", "election.configure", "election.approve", "election.open", "election.close", "voter_roll.manage", "nomination.review", "results.prepare", "results.approve", "results.publish", "election.monitor"].includes(permission))
  );
  const voterOnlyExperience = isVoter && !isContender && !canManageElection && !canManageAccounts && !canReviewRequests;

  return <PublicLayout>
    <PageIntro title="Dashboard" description="One shared workspace for your university account, election activity and permission-authorized responsibilities." />
    <section className="content-section">
      <div className="container">
        <div className="dashboard-welcome">
          <div><p className="eyebrow">Signed in as {auth.email}</p><h2>Welcome, {auth.fullName}</h2><p>Only data permitted by your current account, role scopes and election eligibility is shown here.</p></div>
          <SignOutButton />
        </div>
        <div className="dashboard-role-context">
          <p className="eyebrow">Your active role assignments</p>
          {auth.roles.length ? <div className="role-grid">{auth.roles.map((role) => <article className="role-card" key={role.code + "-" + role.scopeType + "-" + (role.scopeId ?? "global")}><h3>{role.name}</h3><p><strong>Scope:</strong> {role.scopeType}{role.scopeId ? " · " + role.scopeId : ""}</p></article>)}</div> : <p className="empty-state compact">Your account is active, but no operational role is assigned. You may request access for review.</p>}
        </div>
        <div className="dashboard-metrics">
          <Metric label={voterOnlyExperience ? "Eligible elections" : "Elections available"} value={voterOnlyExperience ? voterElections.length : availableElectionCount} description={voterOnlyExperience ? "Elections where your account has active voter eligibility." : "Publicly available elections and elections within your assigned scope."} />
          <Metric label="Voting open now" value={openCount} description="Elections currently within their approved voting window." />
          <Metric label="Active eligibility records" value={eligibleContestCount} description="Contest eligibility records assigned to your account." />
          <Metric label={isContender ? "My nominations" : "Upcoming elections"} value={isContender ? myNominations.length : upcomingCount} description={isContender ? "Your own nomination records only." : "Visible elections with a future voting start date."} />
        </div>

        <div className="dashboard-columns">
          {!voterOnlyExperience ? <section className="prose-panel">
            <div className="section-heading-row"><div><p className="eyebrow">Election information</p><h2>Available elections</h2></div><Link className="inline-link" href="/elections">Public election page →</Link></div>
            {elections.length ? <div className="dashboard-record-list">{elections.map((election) => <article className="dashboard-record" key={election.id}>
              <div><h3>{election.title}</h3><p>{election.type} election · {election.votingOpen.toLocaleDateString("en-GB")} – {election.votingClose.toLocaleDateString("en-GB")}</p><p className="form-help">Nomination window: {election.nominationOpen ? election.nominationOpen.toLocaleDateString("en-GB") : "Not set"} – {election.nominationClose ? election.nominationClose.toLocaleDateString("en-GB") : "Not set"}</p></div>
              <span className={`status-pill status-${election.state.toLowerCase()}`}>{election.state.replaceAll("_", " ")}</span>
            </article>)}</div> : <div className="empty-state"><h3>No elections available</h3><p>There are no published elections or elections in your assigned scope to display.</p></div>}
          </section> : null}

          {(isVoter || voterElections.length > 0) ? <section className="prose-panel">
            <p className="eyebrow">Voter services</p><h2>My eligible elections</h2>
            <p>Your eligibility is checked for each contest. This dashboard never displays or links your identity to ballot selections.</p>
            {voterElections.length ? <div className="dashboard-record-list">{voterElections.map((election) => {
              const openNow = election.state === "OPEN" && election.votingOpen <= now && election.votingClose > now;
              const label = openNow ? "Voting open" : election.state === "PUBLISHED" ? "Results published" : election.state === "CLOSED" || election.votingClose <= now ? "Closed" : "Scheduled";
              return <article className="dashboard-record" key={election.id}>
                <div><h3>{election.title}</h3><p><strong>Voting window:</strong> {formatElectionTime(election.votingOpen, election.timezone)} – {formatElectionTime(election.votingClose, election.timezone)}</p><p><strong>Eligible positions:</strong> {[...election.positions].sort().join(", ")}</p>{openNow ? <p className="form-help">Ballot submission is not available in this build. Viewing this dashboard does not cast a vote.</p> : null}</div>
                <span className={"status-pill status-" + (openNow ? "open" : election.state.toLowerCase())}>{label}</span>
              </article>;
            })}</div> : <div className="empty-state compact"><p>No active voter eligibility records are available for a scheduled, open, closed or published election.</p></div>}
          </section> : null}

          <section className="prose-panel">
            {isContender ? <>
              <p className="eyebrow">My activity</p><h2>My nominations</h2>
              {myNominations.length ? <div className="dashboard-record-list">{myNominations.map((nomination) => <article className="dashboard-record" key={nomination.id}>
                <div><h3>{nomination.contestIdRelation.position}</h3><p>{nomination.contestIdRelation.electionIdRelation.title}</p><p className="form-help">Plan status: {nomination.planStatus?.replaceAll("_", " ") || "Not submitted"}</p></div>
                <span className={`status-pill status-${nomination.status.toLowerCase()}`}>{nomination.status.replaceAll("_", " ")}</span>
              </article>)}</div> : <div className="empty-state compact"><p>You have no nomination records. Contender access and nomination eligibility must be approved for the relevant contest before submission.</p></div>}
            </> : null}
            <h2 style={{ marginTop: 24 }}>Recent notifications</h2>
            {notifications.length ? <div className="dashboard-record-list">{notifications.map((notification) => <article className="dashboard-record" key={notification.id}><div><h3>{notification.template.replaceAll("_", " ")}</h3><p>{notification.at.toLocaleString("en-GB")}</p></div><span className={`status-pill status-${notification.deliveryStatus.toLowerCase()}`}>{notification.deliveryStatus}</span></article>)}</div> : <p className="empty-state compact">No notifications are available for your account.</p>}
          </section>
        </div>

        <section className="prose-panel" style={{ marginTop: 24 }}>
          <p className="eyebrow">Role-based services</p><h2>Your permitted services</h2>
          <div className="dashboard-shortcuts">
            <Link className="dashboard-shortcut" href="/account"><strong>Account and roles</strong><span>Review your account status and active role scopes.</span></Link>
            <Link className="dashboard-shortcut" href="/account/access-request"><strong>Request access</strong><span>Submit a scoped role request for independent review.</span></Link>
            {isContender ? <Link className="dashboard-shortcut" href="/contender"><strong>Contender workspace</strong><span>Review your own nomination status, qualifications and recorded reviewer feedback.</span></Link> : null}
            {canManageAccounts ? <Link className="dashboard-shortcut" href="/admin"><strong>System administration</strong><span>Review account lifecycle and role-access activity.</span></Link> : null}
            {canReviewRequests ? <Link className="dashboard-shortcut" href="/admin/access-requests"><strong>Access request review</strong><span>Review requests; a separate administrator grants approved roles.</span></Link> : null}
            {canManageElection ? <Link className="dashboard-shortcut" href="/election-office"><strong>Election office</strong><span>Review elections, nomination workload and pending approvals within your assigned scope.</span></Link> : null}
            <Link className="dashboard-shortcut" href="/results"><strong>Published results</strong><span>View results after official validation and publication.</span></Link>
          </div>
        </section>

        {(pendingApprovals > 0 || accessRequests > 0 || upcomingCount > 0) ? <p className="dashboard-footnote">{pendingApprovals > 0 ? `${pendingApprovals} approval item(s) require attention in your assigned scope. ` : ""}{accessRequests > 0 ? `${accessRequests} of your access requests are awaiting review. ` : ""}{upcomingCount > 0 ? `${upcomingCount} election(s) have a future voting start date.` : ""}</p> : null}
      </div>
    </section>
  </PublicLayout>;
}
