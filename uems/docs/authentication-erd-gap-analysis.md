# Authentication Phase — Corrected ERD Reconciliation

The corrected UEMS ERD is the source of truth for persistence design. It defines `iam.user_account` with `idp_subject`, unique email, account status and MFA enrollment; the diagram explicitly states identity comes from the university identity provider and there is no local password in `user_account`. It also defines scoped `iam.user_role` assignments and role/permission joins, and a university affiliation record with member type and verification status.

## Required alignment

1. Use the approved university identity provider as the default authentication authority. Do not add a local password column to `iam.user_account` unless the university explicitly approves a local-credentials architecture and the ERD is revised.
2. The admin-created university identity must exist before the user can complete sign-in/onboarding. Match the authenticated IdP subject to the pre-created record and verified institutional affiliation; never create a student/staff/committee account merely because someone typed a university email into a public form.
3. The current ERD excerpt does not show invitation/onboarding tokens or public role-request decisions. Before implementation, add reviewed persistence for expiring single-use invitation/onboarding tokens and pending external role requests/decisions (or document an equivalent approved provider-backed workflow). Store only token hashes, expiry, consumption/revocation timestamps, and actor references.
4. Reuse `iam.user_role` for scoped role grants and revocation. Do not encode voter or contender as mutually exclusive global user types.
5. Student affiliation verification and account status are not election eligibility. The voting zone's eligibility record determines whether the student can vote in a specific election/contest. Nomination status/history determines whether the student has been approved to contest a particular position.
6. A role request and an invitation do not grant access. Grant roles only after verification/approval and record the grantor, scope, reason, and audit event.
7. Authentication and account lifecycle audit events must not contain passwords, bearer tokens, invitation tokens, session secrets, or ballot selections.

## Current repository implementation gap

The repository's current `package.json` contains Next.js and React only. There is no authentication provider SDK, database driver/ORM, migration directory, schema, or automated test suite. The repository therefore cannot currently enforce the above rules in production. Implementing only a sign-in form or hard-coded role checks would be misleading and unsafe.

## Required decisions before coding

- Confirm the university identity provider and its subject/email verification contract.
- Confirm the PostgreSQL connection and migration/ORM strategy that will implement the corrected ERD.
- Confirm which non-university roles may self-register, who reviews each role request, and whether MFA is mandatory for each privileged role.
- Approve the invitation and role-request persistence additions.
