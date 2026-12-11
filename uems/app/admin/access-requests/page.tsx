import Link from "next/link";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getAuthContext } from "@/lib/auth/session";
import { hasGlobalPermission } from "@/lib/auth/authorization";
import { PublicLayout, PageIntro } from "@/app/components/public-site";
import { RequestDecisionActions } from "./request-decision-actions";
import { RoleGrantAction } from "./role-grant-action";

export default async function AdminAccessRequestsPage() {
  const auth = await getAuthContext();
  if (!auth) redirect("/sign-in");
  if (!hasGlobalPermission(auth, "registration.review")) {
    return <PublicLayout><PageIntro title="Access requests" description="Restricted role and access review." /><section className="content-section"><div className="container"><div className="prose-panel"><h2>Access denied</h2><p>Your account cannot review access requests.</p><Link className="button button-outline" href="/account">Return to account</Link></div></div></section></PublicLayout>;
  }
  const requests = await prisma.registrationRequest.findMany({
    where: { status: { in: ["PENDING_REVIEW", "CHANGES_REQUESTED", "APPROVED"] } },
    orderBy: { createdAt: "desc" },
    take: 100,
    include: {
      linkedUserIdRelation: { select: { id: true, fullName: true, email: true, status: true } },
      requestedRoleCodeRelation: { select: { name: true } },
      grantedRoles: { where: { revokedAt: null }, select: { id: true, scopeType: true, scopeId: true, validUntil: true } },
    },
  });
  const canGrant = hasGlobalPermission(auth, "role.manage");
  return <PublicLayout><PageIntro title="Access requests" description="Review requested roles and grant only separately approved, scoped assignments." />
    <section className="content-section"><div className="container">
      <div className="prose-panel"><h2>Request queue</h2><p>Approving a request does not immediately grant permissions. A different administrator must grant the approved role, and the grant is checked against scope, eligibility or qualification requirements.</p><p><Link className="inline-link" href="/admin/accounts">Return to account administration →</Link></p></div>
      <div className="request-list">
        {requests.map((item) => <article className="request-card" key={item.id}>
          <div className="request-card-head"><div><p className="eyebrow">{item.requestedRoleCode}</p><h2>{item.linkedUserIdRelation?.fullName || item.fullName}</h2><p>{item.linkedUserIdRelation?.email || item.email}</p></div><span className={`status-pill status-${item.status.toLowerCase()}`}>{item.status.replaceAll("_", " ")}</span></div>
          <dl className="request-details"><div><dt>Requested role</dt><dd>{item.requestedRoleCodeRelation.name}</dd></div><div><dt>Scope</dt><dd>{item.requestedScopeType}{item.requestedScopeId ? ` · ${item.requestedScopeId}` : " · Global"}</dd></div><div><dt>Requested</dt><dd>{item.createdAt.toLocaleDateString("en-GB")}</dd></div><div><dt>Reviewer</dt><dd>{item.reviewedBy || "Not reviewed"}</dd></div></dl>
          <p><strong>Reason for access</strong><br />{item.purpose}</p>
          {item.decisionReason ? <p><strong>Decision reason</strong><br />{item.decisionReason}</p> : null}
          {item.status === "PENDING_REVIEW" || item.status === "CHANGES_REQUESTED" ? <RequestDecisionActions requestId={item.id} /> : null}
          {item.status === "APPROVED" && item.grantedRoles.length === 0 && item.linkedUserIdRelation && canGrant ? <RoleGrantAction userId={item.linkedUserIdRelation.id} requestId={item.id} roleCode={item.requestedRoleCode} isReviewer={item.reviewedBy === auth.userId} /> : null}
          {item.grantedRoles.length ? <p className="auth-success">Role already granted. Assignment is scoped and auditable.</p> : null}
        </article>)}
        {requests.length === 0 ? <div className="empty-state"><h3>No access requests</h3><p>There are no pending or recently approved requests to review.</p></div> : null}
      </div>
    </div></section>
  </PublicLayout>;
}
