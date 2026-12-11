# UEMS Authentication and Account Lifecycle

Status: implementation specification for the authentication-only phase. This repository currently contains the Next.js starter scaffold; no authentication provider, database client, migrations, or API authorization layer is present. Do not treat this document as proof that authentication is implemented.

## Scope

Implement only authentication, account lifecycle, and role/permission assignment. Do not implement election workflows, voting, nominations, dashboards, or unrelated features in this phase.

## Identity classes and registration policy

### University-managed identities

Applies to students, lecturers, university staff, and university-designated election committee members.

1. An administrator imports or creates a university identity record using the authoritative university identifier and verified institutional details.
2. The record begins in `PENDING_INVITATION`; it is not yet an authenticated active account.
3. The system issues a single-use, expiring invitation to a verified contact channel. Store only a hash of the invitation token.
4. The user opens the invitation, proves control of the invited contact, sets a password (or completes the configured identity-provider flow), and accepts applicable terms.
5. The server rechecks token expiry, token use, record status, and identifier matching in one transaction before activating the account.
6. The user can sign in only when account status is `ACTIVE`. Unknown university identities cannot self-enrol through the public registration endpoint.
7. An administrator may revoke an invitation, suspend/deactivate an account, or reissue an invitation. Passwords are never viewable by administrators.

### Other election personnel

Observers, auditors, support officers, complaint/dispute officers, and other non-university election personnel may use a separate public registration flow where enabled.

1. The registrant submits identity/contact details and requests an allowed role (or roles) with the reason, organization, and election scope where applicable.
2. The new account is `PENDING_REVIEW`; it has no privileged access while pending.
3. An authorized reviewer verifies the request and approves or rejects it with a recorded reason.
4. Approval assigns only the requested, permitted role(s), limited to the approved election/faculty/contest scope. High-privilege roles must never be self-selected or self-approved.
5. The registrant receives an expiring verification/invitation link and completes credential setup before activation where credentials are locally managed.

## Account status model

Use explicit server-side states, at minimum:

- `PENDING_INVITATION`: university record exists; user has not completed invitation.
- `PENDING_REVIEW`: public role request is awaiting approval.
- `ACTIVE`: identity verified and account permitted to authenticate.
- `SUSPENDED`: access temporarily blocked by an authorized action.
- `DEACTIVATED`: access revoked; historical audit records retained.
- `INVITATION_EXPIRED`: invitation expired; reissue required.

Status transitions must be validated server-side and audit logged. A pending, suspended, deactivated, or expired account must not receive a usable session.

## Student role model: voter and contender

A student has one university identity and may have multiple scoped capabilities. Do not create duplicate accounts for voter and contender.

- `ACTIVE` is an account status, not proof of election eligibility.
- Voter access requires an active account **and** a server-verified eligibility record for the specific election/contest.
- Contender access requires an active student account, an explicit nomination application for a particular position/contest, eligibility checks, and approval by the authorized nomination reviewer/committee.
- A student may be a voter and a contender at the same time, but only for the contests where each permission is valid.
- A nomination request is not an approved contender role. Track nomination status separately: `DRAFT`, `SUBMITTED`, `UNDER_REVIEW`, `CORRECTION_REQUIRED`, `APPROVED`, `REJECTED`, `WITHDRAWN`.
- Contender permissions must be scoped to the approved election and position. Approval for one position must not grant contender permissions for every position.
- Candidate/contender status must not disable voter eligibility unless an explicit, approved university rule requires it.

## Role and permission controls

Use server-side RBAC with scoped assignments, not a client-selected role string. Recommended role families based on the UEMS role document include:

- System Administrator
- Election Administrator
- Election Committee / Approver
- Election Chair (if formally authorized)
- Student (with separate voter eligibility and nomination state)
- Lecturer / University Staff
- Observer
- Auditor
- Support Officer
- Nomination Reviewer
- Voter Roll / Data Steward
- Complaints / Dispute Officer
- Security / Incident Officer
- Data Protection Officer
- Infrastructure / DBA
- Communications Officer
- Ballot Key Custodian

Additional roles are proposed and must be approved by the university before they are enabled. Enforce separation of duties: one account must not combine conflicting election configuration, approval, result certification, and audit-log administration permissions. Require MFA for privileged roles. Role changes require authorization, reason, scope, and an audit event.

## Authentication and session requirements

- Store password hashes using a modern, memory-hard password hashing algorithm; never store or log plaintext passwords.
- Use secure, HTTP-only, SameSite cookies; require HTTPS in production; rotate session identifiers after authentication and privilege changes.
- Enforce idle expiry and absolute session lifetime on the server. Revoke sessions on suspension/deactivation, password reset, and relevant role changes.
- Rate-limit sign-in, password recovery, invitation redemption, public registration, and role-request endpoints using a shared server-side store and trusted-proxy-aware client IP resolution.
- Return generic sign-in/recovery errors to avoid account enumeration.
- Use one-time, hashed, expiring tokens for invitations, email verification, and password reset; consume tokens atomically.
- Validate authorization on every server action/API/route handler. Hiding a link in the UI is not authorization.
- Apply CSRF protection where applicable, input validation, safe redirect allowlists, security headers, and secure error handling.
- Never log passwords, session tokens, invitation/reset tokens, or ballot selections.
- Audit authentication successes/failures, invitations, account state changes, role requests/decisions, role/scope changes, session revocations, and security events. Audit records should be append-only and inaccessible for modification by ordinary administrators.

## Required persistence concepts

Map these concepts to the approved ERD/database rather than creating conflicting duplicate tables:

- User account and authoritative university identity reference
- Account status and verified contact methods
- Invitation / verification / password-reset token hashes, expiry, consumption timestamp
- Role catalogue and permission catalogue
- User-role assignments with scope, grantor, reason, status, and timestamps
- Role requests with requested role/scope, justification, reviewer, decision, and decision reason
- Student identity/profile linked to the university record
- Election/contest voter eligibility (separate from account status)
- Nomination application and append-only nomination history
- Sessions or server-side session records
- Append-only authentication/security audit events

Use unique constraints for institutional identifiers and normalized email/contact identifiers where policy requires them; foreign keys for relationships; transactions for invitation redemption and role assignment; and indexes for status, identifier, token expiry, and scoped role lookup. Do not store a voter-to-ballot link as part of authentication data.

## Acceptance criteria

1. A university user whose institutional record does not exist cannot self-register as a student/staff/committee member.
2. An administrator-created university record cannot sign in until the invitation is validly redeemed and the account is active.
3. Expired, reused, revoked, or mismatched invitation tokens are rejected atomically.
4. Public role registration creates a pending request and grants no permissions before approval.
5. A registrant cannot request or grant themselves a privileged role or approve their own request.
6. Suspended/deactivated users are rejected by every protected server endpoint and existing sessions are revoked.
7. An active student without contest eligibility cannot access that contest's ballot.
8. An active eligible student can have voter access while separately applying to contest a position.
9. A submitted nomination does not grant contender permissions until authorized approval; approval is position/election scoped.
10. Every sensitive account/role lifecycle action is auditable without recording secrets.
11. Automated tests cover role escalation, direct API access, invitation replay/expiry, concurrent token redemption, session revocation, and cross-election scope isolation.
12. Authentication implementation must use the repository's actual database/ERD and approved provider; do not add a mock-only login or hard-coded credentials.

## Implementation gate

Before production code is added, inspect and reconcile the supplied corrected ERD with the repository. Confirm the intended database/ORM and password or university identity-provider strategy. The current repository manifest has only Next.js/React and no database/auth dependencies, so secure persistent authentication cannot be honestly represented as complete until persistence, migrations, secrets, and integration tests are in place.
