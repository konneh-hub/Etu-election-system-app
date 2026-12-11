import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getAuthContext } from "@/lib/auth/session";
import { hasGlobalPermission } from "@/lib/auth/authorization";
import { withRlsContext } from "@/lib/db/rls-context";
import { PublicLayout, PageIntro } from "@/app/components/public-site";

const electionPermissions = ["election.create", "election.configure", "election.approve", "election.open", "election.close", "voter_roll.manage", "nomination.review", "results.prepare", "results.approve", "results.publish", "election.monitor"];
const globalPermissions = electionPermissions;

function Metric({ label, value, detail }: { label: string; value: number; detail: string }) {
  return <article className="dashboard-metric"><p className="dashboard-metric-label">{label}</p><p className="dashboard-metric-value">{value}</p><p className="dashboard-metric-description">{detail}</p></article>;
}

export default async function ElectionOfficePage() {
  const auth = await getAuthContext();
  if (!auth) redirect("/sign-in");
  const permittedRoles = auth.roles.filter((role) => role.permissions.some((permission) => electionPermissions.includes(permission)) && (role.scopeType === "GLOBAL" || role.scopeType === "ELECTION" && Boolean(role.scopeId)));
  if (!permittedRoles.length) redirect("/dashboard");

  const hasGlobalScope = hasGlobalPermission(auth, "election.monitor");
  const hasGlobalApprovalScope = ["election.approve", "results.approve", "results.publish"].some((permission) => hasGlobalPermission(auth, permission));
  const electionIds = [...new Set(permittedRoles.filter((role) => role.scopeType === "ELECTION" && role.scopeId).map((role) => role.scopeId as string))];
  const where = hasGlobalScope ? {} : { id: { in: electionIds } };
  const now = new Date();

  const [elections, electionCount, openCount, pendingNominations, pendingApprovals] = await Promise.all([
    prisma.election.findMany({
      where,
      orderBy: [{ votingOpen: "asc" }, { createdAt: "desc" }],
      take: 50,
      select: { id: true, title: true, type: true, state: true, votingOpen: true, votingClose: true, nominationOpen: true, nominationClose: true },
    }),
    prisma.election.count({ where }),
    prisma.election.count({ where: { ...where, state: "OPEN", votingOpen: { lte: now }, votingClose: { gt: now } } }),
    permittedRoles.some((role) => role.permissions.includes("nomination.review"))
      ? withRlsContext({
          userId: auth.userId,
          electionIds: [...new Set(permittedRoles.filter((role) => role.permissions.includes("nomination.review") && role.scopeType === "ELECTION" && role.scopeId).map((role) => role.scopeId as string))],
          canReviewNominations: true,
          globalElectionReview: hasGlobalPermission(auth, "nomination.review"),
        }, (tx) => tx.nomination.count({
          where: {
            status: { in: ["SUBMITTED", "UNDER_REVIEW"] },
            ...(hasGlobalPermission(auth, "nomination.review") ? {} : { contestIdRelation: { electionId: { in: electionIds } } }),
          },
        }))
      : Promise.resolve(0),
    permittedRoles.some((role) => role.permissions.some((permission) => ["election.approve", "results.approve", "results.publish"].includes(permission)))
      ? prisma.approval.count({ where: { decision: "PENDING", ...(hasGlobalApprovalScope ? {} : { electionId: { in: electionIds } }) } })
      : Promise.resolve(0),
  ]);

  return <PublicLayout><PageIntro title="Election office" description="A scoped overview of election records and review workload assigned to your university role." />
    <section className="content-section"><div className="container">
      <div className="dashboard-welcome"><div><p className="eyebrow">Restricted workspace</p><h2>{auth.fullName}</h2><p>Election records are limited to your assigned election scope unless your role explicitly grants global election access.</p></div><Link className="button button-outline" href="/dashboard">Return to dashboard</Link></div>
      <div className="dashboard-metrics"><Metric label="Assigned elections" value={electionCount} detail="Election records within your permitted scope."/><Metric label="Voting open now" value={openCount} detail="Elections currently within their approved voting window."/><Metric label="Nominations awaiting review" value={pendingNominations} detail="Submitted or under-review nominations in your scope."/><Metric label="Pending approvals" value={pendingApprovals} detail="Approval records awaiting a decision in your scope."/></div>
      <div className="prose-panel"><h2>Scoped election register</h2><p className="form-help">This view is read-only. Election creation, schedule changes, voter-roll imports, nomination decisions and election opening/closing require their documented workflow pages and server-side approval operations; this overview does not execute those actions.</p>
        {elections.length ? <div className="dashboard-record-list">{elections.map((election) => <article className="dashboard-record" key={election.id}><div><h3>{election.title}</h3><p>{election.type} · Voting: {election.votingOpen.toLocaleString("en-GB")} – {election.votingClose.toLocaleString("en-GB")}</p><p className="form-help">Nomination: {election.nominationOpen?.toLocaleString("en-GB") || "Not set"} – {election.nominationClose?.toLocaleString("en-GB") || "Not set"}</p></div><span className={`status-pill status-${election.state.toLowerCase()}`}>{election.state.replaceAll("_", " ")}</span></article>)}</div> : <div className="empty-state compact"><p>No elections are assigned to this role. If you expect access, request the appropriate scope from the university administrator.</p></div>}
      </div>
      <div className="dashboard-shortcuts" style={{marginTop:22}}><Link className="dashboard-shortcut" href="/elections"><strong>Public election information</strong><span>Review notices currently intended for public display.</span></Link>{auth.roles.some((role) => role.permissions.includes("registration.review")) ? <Link className="dashboard-shortcut" href="/admin/access-requests"><strong>Access requests</strong><span>Review role-access requests only if your permission allows it.</span></Link> : null}</div>
    </div></section>
  </PublicLayout>;
}
