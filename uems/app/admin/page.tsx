import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getAuthContext } from "@/lib/auth/session";
import { hasGlobalPermission } from "@/lib/auth/authorization";
import { PublicLayout, PageIntro } from "@/app/components/public-site";

function AdminMetric({ label, value, detail }: { label: string; value: number; detail: string }) {
  return <article className="dashboard-metric"><p className="dashboard-metric-label">{label}</p><p className="dashboard-metric-value">{value}</p><p className="dashboard-metric-description">{detail}</p></article>;
}

export default async function AdminHomePage() {
  const auth = await getAuthContext();
  if (!auth) redirect("/sign-in");
  if (!hasGlobalPermission(auth, "account.manage")) redirect("/dashboard");

  const [active, pending, suspended, requests, recentAccounts] = await Promise.all([
    prisma.userAccount.count({ where: { status: "ACTIVE", deletedAt: null } }),
    prisma.userAccount.count({ where: { status: "PENDING_ACTIVATION", deletedAt: null } }),
    prisma.userAccount.count({ where: { status: "SUSPENDED", deletedAt: null } }),
    prisma.registrationRequest.count({ where: { status: { in: ["PENDING_REVIEW", "CHANGES_REQUESTED"] } } }),
    prisma.userAccount.findMany({
      where: { deletedAt: null },
      orderBy: { createdAt: "desc" },
      take: 6,
      select: { id: true, fullName: true, email: true, status: true, createdAt: true },
    }),
  ]);

  return <PublicLayout><PageIntro title="System administration" description="Review account lifecycle and access-request activity. Actions remain subject to server-side authorization and audit controls." />
    <section className="content-section"><div className="container">
      <div className="dashboard-welcome"><div><p className="eyebrow">System administrator</p><h2>{auth.fullName}</h2><p>Platform account and role administration only. This role does not grant access to ballot choices.</p></div><Link className="button button-primary" href="/admin/accounts">Manage accounts</Link></div>
      <div className="dashboard-metrics"><AdminMetric label="Active accounts" value={active} detail="Accounts currently permitted to sign in."/><AdminMetric label="Awaiting activation" value={pending} detail="Invitation recipients who have not activated their accounts."/><AdminMetric label="Suspended accounts" value={suspended} detail="Accounts blocked from starting a session."/><AdminMetric label="Access requests" value={requests} detail="Requests awaiting a review decision."/></div>
      <div className="dashboard-columns">
        <section className="prose-panel"><h2>Recently created accounts</h2>{recentAccounts.length ? <div className="dashboard-record-list">{recentAccounts.map((account) => <article className="dashboard-record" key={account.id}><div><h3>{account.fullName}</h3><p>{account.email}</p><p className="form-help">Created {account.createdAt.toLocaleDateString("en-GB")}</p></div><span className={`status-pill status-${account.status.toLowerCase()}`}>{account.status.replaceAll("_", " ")}</span></article>)}</div> : <div className="empty-state compact"><p>No accounts have been created.</p></div>}<p style={{marginTop:18}}><Link className="button button-outline" href="/admin/accounts">Open account management</Link></p></section>
        <section className="prose-panel"><h2>Administration tasks</h2><div className="dashboard-shortcuts"><Link className="dashboard-shortcut" href="/admin/accounts"><strong>Accounts and affiliations</strong><span>Create accounts, reissue invitations, review account status and verify university affiliation.</span></Link><Link className="dashboard-shortcut" href="/admin/access-requests"><strong>Role access requests</strong><span>Review scoped role requests and require a separate administrator for role grants.</span></Link><Link className="dashboard-shortcut" href="/account"><strong>My account</strong><span>Review your own active roles and session security.</span></Link></div><p className="form-help" style={{marginTop:16}}>Audit logs remain access-controlled; this page does not expose private audit events or ballot data.</p></section>
      </div>
    </div></section>
  </PublicLayout>;
}
