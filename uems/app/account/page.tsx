import Link from "next/link";
import { redirect } from "next/navigation";
import { getAuthContext } from "@/lib/auth/session";
import { hasGlobalPermission } from "@/lib/auth/authorization";
import { PublicLayout, PageIntro } from "@/app/components/public-site";
import { SignOutButton } from "@/app/components/auth-actions";

export default async function AccountPage() {
  const auth = await getAuthContext();
  if (!auth) redirect("/sign-in");
  return <PublicLayout><PageIntro title="Your UEMS account" description="Review your account and the role scopes currently assigned to you." />
    <section className="content-section"><div className="container">
      <div className="content-grid">
        <div className="prose-panel"><p className="eyebrow">Signed in</p><h2>{auth.fullName}</h2><p>{auth.email}</p><p>Your account is active. Every protected operation checks your current session, account status, role permissions and approved scope on the server.</p><div className="auth-action-row"><Link className="button button-primary" href="/dashboard">Open dashboard</Link><SignOutButton />{hasGlobalPermission(auth, "account.manage") ? <Link className="button button-outline" href="/admin/accounts">Manage accounts</Link> : null}</div></div>
        <aside className="side-panel"><h2>Security</h2><ul className="list-clean"><li><span className="list-check">✓</span><span>Session expires after 30 minutes of inactivity and has a 12-hour absolute limit.</span></li><li><span className="list-check">✓</span><span>Password recovery revokes existing sessions.</span></li><li><span className="list-check">✓</span><span>Account activation does not automatically establish voter eligibility.</span></li></ul></aside>
      </div>
      <div className="prose-panel" style={{ marginTop: 28 }}><h2>Assigned role contexts</h2><p>One active account may hold multiple roles, such as voter and contender. Scoped permissions apply only to the assigned election, faculty or contest; a contender assignment does not itself prove candidacy eligibility.</p>
        {auth.roles.length ? <div className="role-grid">{auth.roles.map((role) => <article className="role-card" key={`${role.code}-${role.scopeType}-${role.scopeId || "global"}`}><h3>{role.name}</h3><p><strong>Scope:</strong> {role.scopeType}{role.scopeId ? ` · ${role.scopeId}` : ""}</p><p className="form-help">{role.permissions.length ? role.permissions.join(", ") : "No operational permissions are granted by this role alone."}</p></article>)}</div> : <p className="empty-state">No active role assignments are available. Contact the university administrator if you believe this is incorrect.</p>}
        <p style={{ marginTop: 20 }}><Link className="button button-outline" href="/account/access-request">Request additional election access</Link></p>
      </div>
    </div></section>
  </PublicLayout>;
}
