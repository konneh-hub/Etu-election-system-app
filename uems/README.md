# UEMS — University Election Management System

UEMS is a web application being developed for Eastern Technical University of Sierra Leone (ETU-SL) to support a secure, impartial, accessible and auditable university election process. The intended system covers public election information, account and role administration, election setup and approval, candidate nominations, voter eligibility, voting, election monitoring, certification and publication of results, and privacy-preserving audit evidence.

**Implementation status:** The branch now includes invitation-based local authentication, bounded database sessions, password recovery, scoped RBAC and access-request review, an authenticated user dashboard, PostgreSQL/Prisma migrations and focused row-level security policies. This is not evidence that the complete election lifecycle, voting service, certification or result publication is production-ready. Do not use the system for a live election until the migrations, application checks, RLS behavior, security controls, policy decisions and acceptance tests have been executed and approved.

## Requirements and design documents

The doc/ directory is the requirements baseline. Read the relevant documents before changing product behavior.

- **doc/University_Election_Management_System_SRS.html** — functional and non-functional requirements; proposed baseline requiring stakeholder approval.
- **doc/UEMS_Development_Document.html** — implementation phases, architecture guidance and development constraints.
- **doc/UEMS_User_Roles_Authentication_Corrected.docx** — corrected account lifecycle, role responsibilities and access model.
- **doc/uems-erd-corrected.html** — database entity and relationship reference.
- **doc/01-brand-identity.md** — ETU-SL brand identity, logo use, palette and voice.
- **doc/02-design-system.md** — design tokens, components, status styles and accessibility expectations.
- **doc/03-uems-ui-guidelines (1).md** — role-specific page and workflow guidance.

**Development rules:** AGENTS.md is the canonical engineering guide for agents and contributors. Follow it alongside the source documents. If documents conflict or leave an election policy undecided, record the conflict and request an authorized decision rather than inventing a rule.

## Current public routes

| Route | Purpose |
|---|---|
| / | Public landing page and overview of the election lifecycle |
| /about | System purpose, scope and privacy principles |
| /elections | Public election information and participation guidance |
| /results | Public results area; results must only appear after authorized certification/publication |
| /help | General help and support guidance |
| /sign-in | University account sign-in; public self-registration is not enabled |

Public pages must not expose voter rolls, ballot choices, nomination drafts, internal committee discussions, private audit events or unapproved candidate information. Authenticated routes include `/dashboard`, `/contender`, `/election-office`, `/account`, `/account/access-request`, `/admin`, `/admin/accounts`, `/admin/access-requests`, `/activate-account`, `/forgot-password` and `/reset-password`. `/dashboard` is the single shared signed-in landing page: its data panels and service links are rendered according to the active account's scoped permissions and current voter eligibility, so a user can hold multiple capabilities without separate dashboard identities. The voter panel shows only that user's active eligible contests and does not expose ballot selections; contender activity is limited to the signed-in user's own nomination records. The election-office view is permission/scope based rather than relying only on a role name, and a global `election.monitor` permission is required to list all elections. The election API currently supports scoped listing, draft creation and versioned draft editing, submission for configuration approval, approval/return decisions, separate opening requests and decisions, opening readiness checks, and closing at or after the configured end time through `/api/elections` and `/api/elections/[id]/*`. Opening is blocked unless the voter roll is approved, every contest has active eligible voters, an active encryption key has enough recorded custodians, and (when nominations are configured) each contest has an approved candidate and no unresolved submitted nomination. Voter-roll CSV previews validate institution references against active verified affiliations and reconcile contest coverage; an independent approver must upload the same file (verified by SHA-256) before eligibility rows are atomically replaced. Candidature qualifications are created and reviewed separately from account roles. Qualified contenders can save or submit their own nomination during the approved nomination window; scoped reviewers must start review before approving, rejecting, or requesting corrections. Nomination history is append-only and RLS-protected. The ballot-presentation endpoint `/api/elections/[id]/contests/[contestId]/ballot` rechecks voter authorization and eligibility, exposes approved candidates only, and returns a non-revealing already-voted status. Ballot submission is intentionally not implemented until the university approves the voting protocol, ballot-validity proof and threshold-encryption/key-custody design; there is no plaintext or client-trusted fallback. The election lifecycle endpoint also supports a controlled `CLOSED` to `RESULTS_PENDING` transition. `/api/elections/[id]/contests/[contestId]/results/[resultId]/workflow` handles approval requests, independent approval/return decisions, publication and traceable replacement of already-existing result versions. These result workflow operations do not count or decrypt ballots and do not make a result trustworthy unless it came from an independently verified counting process. The related endpoints are `/api/elections/[id]/contests/[contestId]/qualifications`, `/api/elections/[id]/contests/[contestId]/qualifications/[qualificationId]/decision`, `/api/elections/[id]/contests/[contestId]/nominations`, `/api/elections/[id]/nominations`, and `/api/elections/[id]/nominations/[nominationId]/review`, and `/api/elections/[id]/contests/[contestId]/nominations/[nominationId]/review`. Contest-scoped reviewers can access only their assigned contest; election-wide review endpoints require election-wide permission. Nomination document/photo uploads are not enabled because the source documents require private storage and no approved storage integration is configured; the backend does not accept arbitrary client-supplied storage references. Raw voter rows are not persisted in the import batch; file size and row limits are configurable with `UEMS_VOTER_ROLL_MAX_BYTES` and `UEMS_VOTER_ROLL_MAX_ROWS`. Accounts with the voter capability receive the minimal voter home and see only elections with active voter-roll records; users with contender access can review only their own nomination and qualification records. Protected pages use server-side session and permission checks; recipient notifications, voter-eligibility records and private nomination records use transaction-local PostgreSQL RLS context. When approved data is unavailable, show an honest empty state. Do not fabricate active elections, candidate profiles, results, contact addresses or success messages.

## Intended account and permission model

Accounts and privileges are controlled, not granted through unrestricted public registration.

- **University users:** students, lecturers/staff and other authorized university users enter through the approved account-creation and identity-verification process.
- **Student account:** a student must first be an active, verified user. Voter eligibility is evaluated separately for each election/contest using the approved voter roll and election rules.
- **Contender/candidate:** being a student does not automatically make someone an approved candidate. A contender submits a nomination and can act as a candidate for a specific election/position only after the required review and approval.
- **System administrator:** manages platform settings and accounts within approved scope; the role must not automatically reveal identifiable ballot selections.
- **Election administrator and election committee/approvers:** configure, review and administer only the election workflows assigned to them. Required approvals, separation of duties and reason capture must be enforced server-side.
- **Observer/auditor:** access must be requested and explicitly approved, scoped and time-limited where required. This access is read-only and must not reveal ballot choices.
- **Support personnel:** receive only the minimum information required to assist users and must never see ballot selections.

Every protected page, API, server action and data operation must enforce authentication, account status, role, scope, ownership/assignment and workflow state on the server. Hiding a button is not access control.

## Technology and application structure

The current package manifest specifies Next.js 16.4.2 App Router, React 19.3.0, TypeScript, Tailwind CSS 4 and ESLint 9. PostgreSQL 16 with Prisma ORM 6.19.0 is the persistence stack. The repository includes schema migrations and database integrity checks, but their execution against the target database must be verified separately.

    .
    ├── AGENTS.md                  # Canonical agent and engineering rules
    ├── README.md                  # Product overview and contributor setup
    ├── app/
    │   ├── components/
    │   │   └── public-site.tsx     # Shared public header/footer/layout
    │   ├── about/page.tsx
    │   ├── elections/page.tsx
    │   ├── help/page.tsx
    │   ├── results/page.tsx
    │   ├── sign-in/page.tsx
    │   ├── globals.css             # Global styles and brand tokens
    │   ├── layout.tsx              # Root application layout
    │   └── page.tsx                # Public home page
    ├── doc/                        # SRS, role, data, brand and UI documents
    └── public/                     # Public assets; only approved assets belong here

Check the actual repository before relying on this outline; update this section when the structure changes.

## PostgreSQL and Prisma database

The database implementation follows doc/uems-erd-corrected.html, including its institution-verification and configuration-centre updates. PostgreSQL 16 is the target database. Prisma ORM 6.19.0 is pinned to keep the project on a consistent Prisma toolchain.

### Database layout

The Prisma schema and initial SQL migration define the documented PostgreSQL namespaces:

- **iam** — accounts, sessions, role/permission grants, registration requests and verified institutional affiliations.
- **election** — elections and contests, voter eligibility and import staging, nominations and documents/history, approvals, lock exceptions, election keys/custodians, complaints, notifications, access tokens, candidature qualification/plans, and election configuration/history.
- **voting** — participation receipts and encrypted ballots. The participation record has a unique key on contest and voter reference; the encrypted ballot contains no voter ID, token ID or timestamp.
- **audit** — versioned results and append-only audit events.

To stay within the ERD's 29 persistent-table design, contender plan title/content and plan-review status are stored on the existing nomination record, while nomination approval remains a separate status. Raw voter-import staging is treated as temporary import processing rather than an additional permanent table.

The SQL migration supplies PostgreSQL constraints and triggers that Prisma schema declarations alone cannot express: election-state transition checks, open-election configuration locks, append-only vote/result/history/audit records, and an audit hash chain. It also defines least-privilege database group roles and limited public reporting views. These controls still require execution and verification against the actual target PostgreSQL server.

### Environment setup

1. Install dependencies:

       npm install

2. Copy the safe environment template to your local environment file and replace the placeholders with your own PostgreSQL connection strings. Do not commit .env or real credentials.

       # PowerShell
       Copy-Item .env.example .env

- DATABASE_URL is for the application runtime and should use a least-privilege login granted membership in the uems_app database role.
- DIRECT_URL is for Prisma migrations and must use a dedicated migration/owner account. The initial migration creates PostgreSQL extensions, schemas, types, tables, triggers and group roles, so the migration account needs the corresponding privileges, including role-management permission if the database provider allows it.

3. Generate the Prisma Client:

       npm run db:generate

4. Apply the committed migration to a development database:

       npm run db:migrate

   For a deployment environment with committed migrations, use:

       npm run db:deploy

5. Check migration status or inspect the database:

       npm run db:status
       npm run db:studio

6. Run the database integrity smoke checks against a migrated test database (requires PostgreSQL client tools):

       npm run db:test:integrity

Do not point development migrations at production. The migration uses PostgreSQL-specific SQL; do not replace it with SQLite or run it against a different database engine.

### Important security boundaries

- Never store plaintext passwords, session tokens or one-time access codes. The schema stores session/token hashes.
- The one-time token must be validated and consumed in the same transaction as the authorized participation or plan-submission operation. Application code must re-check account status, current verified affiliation, eligibility, election/contest scope, token purpose and expiry.
- A successful vote must create participation evidence and an encrypted ballot without storing a relationship between the voter and the selected choices. Database constraints alone do not complete the voting service.
- The uems_counting role must not read voting.participation; reporting uses approved views, and administrative/reporting roles must not be granted ballot-choice access.
- Configuration history, nomination history, participation, ballots and audit events are append-only. Result tally fields and version identity are immutable; guarded status metadata transitions preserve approval/publication evidence, and corrections create traceable new result versions rather than rewriting tallies.
- The public election/result views expose only the selected fields and published-result rows; they do not make private voter, nomination, token or ballot data public.

### Database implementation status

The Prisma schema, initial and authentication migrations, RLS migration, runtime client helper, environment template and npm scripts are committed on the feature branch. The migrations have **not** been run against your PostgreSQL instance in this editing session, and Prisma validation, generated-client checks, migration execution, RLS behavior and database integration tests have not yet been verified. Run them against a disposable PostgreSQL 16 test database before deployment.
## Brand and user experience

The working palette from the brand document is sampled from the supplied logo and must be confirmed against the official ETU-SL brand guide before production.

- ETU navy: #0A0A78
- Deep navy: #060655
- Torch gold: #E5A823
- Steel: #8396B6
- Steel tint: #E8ECF5

Use navy for structure and primary actions, white for readable surfaces and gold sparingly as an accent. Never use gold text on white or steel as body text. Keep candidate and ballot options visually neutral and equal. Use plain language, visible keyboard focus, labelled controls, readable errors, semantic structure, reduced-motion support and responsive layouts down to 320px width. Follow the brand, design-system and role UI documents for detailed requirements.

## Security and election integrity

- Deny access by default and authorize every protected operation on the server. Use database RLS for recipient notifications, voter eligibility, private nomination reads and the voting participation/ballot boundary as a second layer. Protected queries must set identity and authorized scope using transaction-local PostgreSQL configuration.
- Use secure sessions with server-enforced idle and absolute expiry, secure cookie settings, rate limiting and tested security headers.
- Validate inputs server-side; use parameterized queries, migrations, constraints and transactions.
- Keep personal identity/eligibility data separate from ballot selections. Never display, email or log a voter's choices.
- Enforce voter eligibility, one accepted vote per contest, safe retry/idempotency and valid election-state transitions in the backend and database—not only in the UI.
- Require authorized review before publishing candidate information or election results. Certified results must be versioned and traceable.
- Record privileged actions and approval reasons where required, while excluding credentials, secrets and ballot selections from logs.
- Do not invent election dates, eligibility rules, vote limits, tie-breaks, retention periods or other university policy.

See AGENTS.md for the full security, workflow, testing and implementation rules.

## Local development

### Requirements

- A supported Node.js version compatible with the installed Next.js release.
- npm.
- A PostgreSQL instance only when working on features that actually use the database; follow the approved environment configuration and never commit real secrets.

### Install and run

    npm install
    npm run dev

Open http://localhost:3000.

### Quality checks

    npm run lint
    npm run build

Run the configured tests and TypeScript checks as well when available. The current package scripts do not declare a dedicated test or type-check script, so verify the available scripts in package.json before assuming they exist. A successful build alone does not prove election workflows or security controls are correct.

## Development workflow

1. Read AGENTS.md and the relevant documents in doc/.
2. Inspect the existing implementation, migrations, tests and current branch before editing.
3. Work on a focused feature branch; do not commit directly to master.
4. Implement business rules in tested server-side modules and database constraints, not only in UI components.
5. Add tests for normal behavior, authorization failures, invalid state transitions, concurrency and privacy boundaries.
6. Run the available checks and report any that could not be run.
7. Update this existing README and relevant source documents when the architecture or implementation status changes. Do not create duplicate README or agent-rule files.
8. Keep changes reviewable and unmerged unless the repository owner explicitly asks for a merge.

## Known implementation boundary

The branch contains authentication, invitation/reset endpoints, scoped RBAC, account/access-review pages, Prisma schema/migrations, RLS policies and a database-backed user dashboard, but these changes have not been executed or tested against the target PostgreSQL environment in this editing session. Email delivery depends on valid SMTP configuration. Election opening/closing and the initial results approval/publication workflow are implemented but remain unverified against PostgreSQL. Voter-roll and nomination workflows require complete acceptance testing. Ballot submission, the approved threshold-encryption/ballot-validity protocol, secure tally generation, independent tally verification and the complete certification pipeline remain critical blockers. No result should be treated as official until the full protocol and end-to-end acceptance tests have been approved and passed.
### Published results API

`GET /api/results` returns only result versions marked `PUBLISHED` whose parent election is also `PUBLISHED`. It supports a bounded `limit` (1–100) and UUID cursor pagination. Draft, validated, approved-but-unpublished, and superseded versions are not exposed. The API reads stored result aggregates only; it does not perform ballot decryption, tallying, or independent tally verification. The scoped `GET /api/elections/[id]/contests/[contestId]/results` endpoint lists bounded, paginated result versions for authorized result-preparation/approval/publication roles without exposing ballot records. The scoped result workflow endpoint can request approval, record an independent approval/return, publish a pre-existing approved version and supersede an earlier published version while preserving its tally and publication evidence. It is not a substitute for the still-missing approved ballot decryption, tallying and certification pipeline.
### Incident and complaint reporting API

`POST /api/incidents` accepts authenticated incident, complaint, or dispute reports. An election reference is optional for platform-wide incidents. The reporter is taken from the server-side session, never from request input. `GET /api/incidents` returns the caller's own reports or, for users with the `complaint.manage` permission, records within their authorized election scope. PostgreSQL RLS applies the same reporter/scope boundary. Incident status changes and assignment remain separate from report creation; no unapproved complaint-adjudication policy is inferred by the create endpoint.
