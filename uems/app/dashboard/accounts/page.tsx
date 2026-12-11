import { Suspense } from "react";
import Link from "next/link";
import { ReviewAccountForm } from "@/components/auth-forms";
import { Brand } from "@/components/public-shell";
import { getPrisma } from "@/lib/db/client";
import { requirePermission } from "@/lib/auth/session";

async function AccountApprovalsContent() {
  await requirePermission("account.approve", {}, "/dashboard/accounts");
  const pendingAccounts = await getPrisma().user.findMany({
    where: { status: "PENDING" },
    orderBy: { createdAt: "asc" },
    take: 200,
    select: {
      id: true,
      email: true,
      createdAt: true,
      emailVerifiedAt: true,
      approvedAt: true,
      studentProfile: {
        select: {
          firstName: true,
          lastName: true,
          studentId: true,
          faculty: { select: { name: true } },
          department: { select: { name: true } },
        },
      },
      staffProfile: {
        select: {
          firstName: true,
          lastName: true,
          staffId: true,
          faculty: { select: { name: true } },
          department: { select: { name: true } },
        },
      },
    },
  });

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <div className="site-container dashboard-nav">
          <Brand />
          <Link className="button button-outline" href="/dashboard">Back to workspace</Link>
        </div>
      </header>
      <section className="site-container access-content">
        <span className="eyebrow">Restricted administration</span>
        <h1>Account approvals</h1>
        <p className="dashboard-lead">Review accounts against the authoritative roster. Approval alone never bypasses email verification; rejected accounts cannot use existing verification links.</p>
        <div className="access-list-panel account-approval-panel">
          <div className="access-list-heading">
            <div><span className="eyebrow">Review queue</span><h2>Pending accounts</h2></div>
            <span className="result-count">Latest {pendingAccounts.length}</span>
          </div>
          {pendingAccounts.length > 0 ? (
            <div className="assignment-list">
              {pendingAccounts.map((account) => {
                const profile = account.studentProfile ?? account.staffProfile;
                const id = account.studentProfile?.studentId ?? account.staffProfile?.staffId;
                const category = account.studentProfile ? "Student" : "Staff";
                const scope = [
                  account.studentProfile?.department?.name ?? account.staffProfile?.department?.name,
                  account.studentProfile?.faculty?.name ?? account.staffProfile?.faculty?.name,
                ].filter(Boolean);

                return (
                  <article className="account-review-row" key={account.id}>
                    <div className="account-review-details">
                      <strong>{profile ? `${profile.firstName} ${profile.lastName}` : account.email}</strong>
                      <span>{category} · {id} · {account.email}</span>
                      <small>{scope.length ? scope.join(" · ") : "No faculty or department on roster"} · Registered {new Intl.DateTimeFormat("en-SL", { dateStyle: "medium", timeZone: "Africa/Freetown" }).format(account.createdAt)}</small>
                      <span className={`email-status${account.emailVerifiedAt ? " email-verified" : ""}`}>
                        {account.emailVerifiedAt ? "Email verified" : "Email verification pending"}
                      </span>
                    </div>
                    <ReviewAccountForm accountId={account.id} />
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="empty-state empty-state-small">
              <h3>No accounts waiting for review</h3>
              <p>New registration requests matched against the roster will appear here.</p>
            </div>
          )}
        </div>
        <div className="dashboard-notice"><strong>Review guidance</strong><span>Roster-derived institutional identity, student/staff ID, faculty, and department are displayed for verification and cannot be changed through this page.</span></div>
      </section>
    </main>
  );
}

export default function AccountApprovalsPage() {
  return (
    <Suspense fallback={
      <main className="dashboard-page">
        <header className="dashboard-header"><div className="site-container dashboard-nav"><Brand /></div></header>
        <section className="site-container dashboard-content"><span className="eyebrow">Restricted administration</span><h1>Loading account approvals</h1><p className="dashboard-lead">Verifying permissions and loading pending registrations…</p></section>
      </main>
    }>
      <AccountApprovalsContent />
    </Suspense>
  );
}
