import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getAuthContext } from "@/lib/auth/session";
import { hasGlobalPermission } from "@/lib/auth/authorization";
import { PublicLayout, PageIntro } from "@/app/components/public-site";
import { AccountCreateForm } from "./account-create-form";
import { InviteAgainButton } from "./invite-again-button";
import { VerifyAffiliationButton } from "./verify-affiliation-button";
import { AccountStatusButton } from "./account-status-button";
import { RoleRevokeButton } from "./role-revoke-button";

export default async function AdminAccountsPage() {
  const auth = await getAuthContext();
  if (!auth) redirect("/sign-in");
  if (!hasGlobalPermission(auth, "account.manage")) {
    return <PublicLayout><PageIntro title="Account administration" description="Restricted system administration." /><section className="content-section"><div className="container"><div className="prose-panel"><h2>Access denied</h2><p>Your account does not have the system-level permission required to manage accounts.</p><Link className="button button-outline" href="/account">Return to account</Link></div></div></section></PublicLayout>;
  }
  const now = new Date();
  const accounts = await prisma.userAccount.findMany({
    orderBy: { createdAt: "desc" },
    take: 50,
    select: {
      id: true, email: true, fullName: true, status: true, createdAt: true, deletedAt: true,
      affiliations: { orderBy: { createdAt: "desc" }, take: 1, select: { id: true, memberType: true, institutionMemberRef: true, verificationStatus: true } },
      roleAssignments: {
        where: { revokedAt: null, validFrom: { lte: now }, OR: [{ validUntil: null }, { validUntil: { gt: now } }] },
        include: { roleIdRelation: { select: { code: true, name: true } } },
      },
    },
  });
  return <PublicLayout><PageIntro title="Account administration" description="Create university accounts, issue secure invitations and review account status." />
    <section className="content-section"><div className="container">
      <div className="content-grid">
        <div className="prose-panel"><h2>Create an account</h2><p>Account creation is controlled by an authorized system administrator. Accounts remain pending until the invitee sets a password. University affiliation stays pending until verified.</p><AccountCreateForm /></div>
        <aside className="side-panel"><h2>Access controls</h2><ul className="list-clean"><li><span className="list-check">✓</span><span>Roles are granted separately from account activation.</span></li><li><span className="list-check">✓</span><span>Voter and contender roles require approved, scoped assignments.</span></li><li><span className="list-check">✓</span><span>Privileged role requests require separate approval.</span></li></ul><p style={{ marginTop: 20 }}><Link className="inline-link" href="/admin/access-requests">Review access requests →</Link></p></aside>
      </div>
      <div className="prose-panel" style={{ marginTop: 28 }}><h2>Recent accounts</h2><p className="form-help">Showing the 50 most recently created accounts. Secrets, password hashes and one-time tokens are never displayed.</p>
        <div className="table-wrap"><table className="admin-table"><thead><tr><th>Name</th><th>Email</th><th>Account status</th><th>Assigned roles</th><th>Affiliation</th><th>Created</th><th>Action</th></tr></thead><tbody>
          {accounts.map((account) => <tr key={account.id}><td>{account.fullName}</td><td>{account.email}</td><td><span className={`status-pill status-${account.status.toLowerCase()}`}>{account.deletedAt ? "DELETED" : account.status.replaceAll("_", " ")}</span></td><td>{account.roleAssignments.length ? <div className="invite-control">{account.roleAssignments.map((assignment) => <div key={assignment.id}><span>{assignment.roleIdRelation.name} · {assignment.scopeType}{assignment.scopeId ? ` · ${assignment.scopeId}` : ""}</span>{account.id !== auth.userId && !account.deletedAt ? <RoleRevokeButton accountId={account.id} assignmentId={assignment.id} roleName={assignment.roleIdRelation.name} /> : null}</div>)}</div> : "No roles"}</td><td>{account.affiliations.length ? <><span className={`status-pill status-${account.affiliations[0].verificationStatus.toLowerCase()}`}>{account.affiliations[0].verificationStatus.replaceAll("_", " ")}</span><p className="form-help">{account.affiliations[0].memberType}: {account.affiliations[0].institutionMemberRef}</p></> : "No affiliation record"}</td><td>{account.createdAt.toLocaleDateString("en-GB", { year: "numeric", month: "short", day: "numeric" })}</td><td><div className="invite-control">{account.status === "PENDING_ACTIVATION" && !account.deletedAt ? <InviteAgainButton accountId={account.id} /> : null}{account.affiliations[0]?.verificationStatus === "PENDING" && !account.deletedAt && account.id !== auth.userId ? <VerifyAffiliationButton accountId={account.id} /> : null}{!account.deletedAt && account.id !== auth.userId ? <AccountStatusButton accountId={account.id} status={account.status} /> : null}{account.status !== "PENDING_ACTIVATION" && !account.affiliations.length && account.id === auth.userId ? "—" : null}</div></td></tr>)}
          {accounts.length === 0 ? <tr><td colSpan={7}>No accounts have been created.</td></tr> : null}
        </tbody></table></div>
      </div>
    </div></section>
  </PublicLayout>;
}
