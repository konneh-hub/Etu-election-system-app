# UEMS Project Structure

This repository is structured for a Next.js and PostgreSQL implementation of the University Election Management System described in `uems-SRS.pdf`.

## Application routes

- `app/(public)/` - Public election notices and published results
- `app/(auth)/` - Registration, login, account activation, and password recovery
- `app/(protected)/student/` - Student election, nomination, voting, and complaint workflows
- `app/(protected)/staff/` - Staff election, nomination, voting, and complaint workflows
- `app/(protected)/admin/` - Role-based administrative and election-management dashboards
- `app/(protected)/observer/` - Read-only election progress and incident views
- `app/(protected)/auditor/` - Read-only audit, reconciliation, and integrity views
- `app/(protected)/returning-officer/` - Counting, result review, and certification workflows

## Source folders

- `components/ui/` - Reusable accessible interface primitives
- `components/layout/` - Navigation, shell, header, and footer components
- `components/domain/` - Election, ballot, candidate, complaint, and result components
- `lib/auth/` - Authentication and session logic
- `lib/rbac/` - Roles, permissions, scopes, and authorization guards
- `lib/elections/` - Election lifecycle and stage-transition rules
- `lib/eligibility/` - Voter and candidate eligibility logic
- `lib/payment/` - Payment verification and reconciliation
- `lib/voting/` - Credential, session, ballot, and receipt logic
- `lib/results/` - Tallying, winner rules, and result versioning
- `lib/audit/` - Append-only audit event logic
- `lib/notifications/` - Email and SMS delivery abstractions
- `lib/imports/` - University student/staff roster imports
- `lib/db/` - PostgreSQL connection and database access
- `lib/validations/` - Shared input and business-rule validation
- `types/` - Shared TypeScript domain types

## Other folders

- `prisma/` - PostgreSQL schema, migrations, seeds, and database constraints
- `public/images/` - Campaign, candidate, university, and public image assets
- `public/icons/` - Static interface and institution icons
- `tests/unit/` - Domain and validation unit tests
- `tests/integration/` - Service, database, and workflow integration tests
- `tests/e2e/` - Browser-level election-flow tests
- `tests/fixtures/` - Approved test fixtures and sample records
- `docs/requirements/` - Requirement and acceptance-traceability documents
- `docs/api/` - API and service contract documentation
- `docs/security/` - Threat model, role matrix, and security controls
- `docs/runbooks/` - Operations, backup, recovery, and incident procedures
- `scripts/` - Controlled local development and maintenance scripts
