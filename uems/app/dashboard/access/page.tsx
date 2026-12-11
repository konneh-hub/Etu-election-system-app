import { Suspense } from "react";
import Link from "next/link";
import { RevokeRoleForm, RoleAssignmentForm } from "@/components/auth-forms";
import { Brand } from "@/components/public-shell";
import { getPrisma } from "@/lib/db/client";
import { requirePermission } from "@/lib/auth/session";

async function AccessAdministrationContent() {
  await requirePermission("roles.manage", {}, "/dashboard/access");
  const prisma = getPrisma();
  const [roles, elections, faculties, departments, assignments] = await Promise.all([
    prisma.role.findMany({
      orderBy: { name: "asc" },
      select: { key: true, name: true, description: true },
    }),
    prisma.election.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.faculty.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
    prisma.department.findMany({
      where: { isActive: true },
      orderBy: { name: "asc" },
      select: { id: true, facultyId: true, name: true },
    }),
    prisma.userRole.findMany({
      where: { revokedAt: null },
      orderBy: { assignedAt: "desc" },
      take: 200,
      select: {
        id: true,
        assignedAt: true,
        electionId: true,
        facultyId: true,
        departmentId: true,
        role: { select: { key: true, name: true } },
        user: { select: { email: true, status: true } },
        election: { select: { name: true } },
        faculty: { select: { name: true } },
        department: { select: { name: true } },
      },
    }),
  ]);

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
        <h1>Role and permission assignments</h1>
        <p className="dashboard-lead">Only global administrators with <code>roles.manage</code> can assign or revoke roles. Scope every assignment narrowly; affected accounts must sign in again after a change.</p>
        <div className="access-grid">
          <section className="access-panel">
            <span className="eyebrow">Grant access</span>
            <h2>Assign a role</h2>
            <p>Assignments are limited to active, approved, verified accounts. Every change is audited.</p>
            <RoleAssignmentForm
              roles={roles}
              elections={elections}
              faculties={faculties}
              departments={departments}
            />
          </section>
          <section className="access-panel access-list-panel">
            <div className="access-list-heading">
              <div><span className="eyebrow">Current access</span><h2>Active assignments</h2></div>
              <span className="result-count">Latest {assignments.length}</span>
            </div>
            {assignments.length > 0 ? (
              <div className="assignment-list">
                {assignments.map((assignment) => {
                  const scopes = [
                    assignment.election?.name,
                    assignment.department?.name,
                    assignment.faculty?.name,
                  ].filter(Boolean);

                  return (
                    <article className="assignment-row" key={assignment.id}>
                      <div className="assignment-details">
                        <strong>{assignment.role.name}</strong>
                        <span>{assignment.user.email} · {assignment.user.status}</span>
                        <small>{scopes.length ? scopes.join(" / ") : "Global scope"}</small>
                      </div>
                      <RevokeRoleForm assignmentId={assignment.id} />
                    </article>
                  );
                })}
              </div>
            ) : (
              <p className="schedule-empty">There are no active role assignments.</p>
            )}
          </section>
        </div>
        <div className="dashboard-notice"><strong>Safety rule</strong><span>The last active global Super Administrator assignment cannot be revoked. Provision the initial administrator through the documented controlled bootstrap process.</span></div>
      </section>
    </main>
  );
}

export default function AccessAdministrationPage() {
  return (
    <Suspense fallback={
      <main className="dashboard-page">
        <header className="dashboard-header"><div className="site-container dashboard-nav"><Brand /></div></header>
        <section className="site-container dashboard-content"><span className="eyebrow">Restricted administration</span><h1>Loading access administration</h1><p className="dashboard-lead">Verifying permissions and loading scoped role assignments…</p></section>
      </main>
    }>
      <AccessAdministrationContent />
    </Suspense>
  );
}
