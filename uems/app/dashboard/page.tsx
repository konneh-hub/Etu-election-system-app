import { Suspense } from "react";
import Link from "next/link";
import { LogoutButton } from "@/components/auth-forms";
import { Brand } from "@/components/public-shell";
import { hasPermission, requireCurrentUser } from "@/lib/auth/session";

async function DashboardContent() {
  const user = await requireCurrentUser("/dashboard");
  const canManageRoles = hasPermission(user, "roles.manage");
  const canApproveAccounts = hasPermission(user, "account.approve");

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <div className="site-container dashboard-nav">
          <Brand />
          <div className="dashboard-user">
            <span className="dashboard-user-name">{user.displayName}</span>
            <LogoutButton />
          </div>
        </div>
      </header>
      <section className="site-container dashboard-content">
        <span className="eyebrow">Your UEMS workspace</span>
        <h1>Welcome, {user.displayName.split(" ")[0]}.</h1>
        <p className="dashboard-lead">Your account is active and verified. Election actions are available only when your eligibility and assigned permissions allow them.</p>
        <div className="dashboard-summary-grid">
          <article className="dashboard-summary">
            <span className="summary-icon" aria-hidden="true">✓</span>
            <div><span>Account status</span><strong>Active &amp; verified</strong></div>
          </article>
          <article className="dashboard-summary">
            <span className="summary-icon" aria-hidden="true">◇</span>
            <div><span>Assigned role{user.roles.length === 1 ? "" : "s"}</span><strong>{user.roles.length ? user.roles.join(", ") : "No roles assigned"}</strong></div>
          </article>
        </div>
        <div className="dashboard-cards">
          <Link className="dashboard-card" href="/elections"><span className="dashboard-card-icon">01</span><h2>Public elections</h2><p>Review official notices, election schedules, and published positions.</p><span className="text-link">Explore elections →</span></Link>
          <Link className="dashboard-card" href="/results"><span className="dashboard-card-icon">02</span><h2>Published results</h2><p>View official aggregate reports after the results process is complete.</p><span className="text-link">View results →</span></Link>
          <Link className="dashboard-card" href="/change-password"><span className="dashboard-card-icon">03</span><h2>Account security</h2><p>Update your password and review the protection on your account.</p><span className="text-link">Change password →</span></Link>
          {canManageRoles && <Link className="dashboard-card" href="/dashboard/access"><span className="dashboard-card-icon">04</span><h2>Access administration</h2><p>Assign and revoke scoped roles for active university accounts.</p><span className="text-link">Manage access →</span></Link>}
          {canApproveAccounts && <Link className="dashboard-card" href="/dashboard/accounts"><span className="dashboard-card-icon">05</span><h2>Account approvals</h2><p>Review registration requests matched against the university roster.</p><span className="text-link">Review accounts →</span></Link>}
        </div>
        <div className="dashboard-notice"><strong>Need help?</strong><span>Contact the ETU elections office if your institutional details or account status need review.</span></div>
      </section>
    </main>
  );
}

export default function DashboardPage() {
  return (
    <Suspense fallback={
      <main className="dashboard-page">
        <header className="dashboard-header"><div className="site-container dashboard-nav"><Brand /></div></header>
        <section className="site-container dashboard-content"><span className="eyebrow">Your UEMS workspace</span><h1>Loading your workspace</h1><p className="dashboard-lead">Checking your account and assigned access…</p></section>
      </main>
    }>
      <DashboardContent />
    </Suspense>
  );
}
