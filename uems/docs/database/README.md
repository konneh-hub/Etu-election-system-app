# UEMS database

UEMS uses PostgreSQL as its system of record. Prisma schema changes and SQL migrations are kept in `prisma/schema.prisma` and `prisma/migrations/`.

## Local setup

1. Copy `.env.example` to `.env`.
2. Start the local PostgreSQL service with `npm run db:up` if Docker Compose is installed, or configure `DATABASE_URL` for an existing PostgreSQL database.
3. Generate the Prisma client with `npm run db:generate`.
4. Apply the development migration with `npm run db:migrate`.
5. Add the built-in roles, permission catalog, and baseline role grants with `npm run db:seed`.
6. Configure `AUTH_SECRET` and SMTP settings from `.env.example` before using account registration or recovery.

The local Compose credentials are for development only. Do not reuse them outside a local environment or commit real `.env` files.

## Migration workflow

- Edit the Prisma schema first, then run `npm run db:validate`.
- Create and review a migration with `npm run db:migrate -- --name <description>`.
- Use `npm run db:deploy` to apply committed migrations in a deployment environment.
- Do not use `prisma db push` against shared or production databases.
- Never edit an already-applied migration. Create a follow-up migration instead.
- The seed installs the built-in least-privilege role-permission matrix, but does not create administrator accounts or grant roles to users. Bootstrap administrators through an audited, controlled process.
- For the first administrator only, verify and approve the designated account, then run `UEMS_BOOTSTRAP_ADMIN_EMAIL=admin@example.edu.sl npm run db:bootstrap-admin` (PowerShell: `$env:UEMS_BOOTSTRAP_ADMIN_EMAIL="admin@example.edu.sl"; npm run db:bootstrap-admin`). This one-time operation requires that no active global Super Administrator assignment already exists; it writes an audit event and revokes existing sessions. Never expose this bootstrap operation as a web route.
- Student and staff sign-up is limited to one active institutional roster record that matches the category, institutional ID, and email. The roster must be loaded from an authoritative source before registration is enabled.
- SMTP is required for verification and password-reset links. Account activation requires a valid roster entry and a verified email; passwords are stored with bcrypt hashes (8 or more characters, at most 72 UTF-8 bytes), and session/recovery tokens are stored only as keyed digests.
- Browser sessions are opaque, database-backed, HttpOnly, SameSite cookies with idle and absolute expiry. Every protected data operation must check active account state and the scoped permission at the server-side data boundary.

## Data integrity and privacy

- Election payment policy and amount are configurable per election; the database does not assume every election requires payment.
- Role assignments can be global or scoped to an election and/or faculty/department. Department scopes require a faculty, and active assignments are unique for each exact scope.
- Voter eligibility and entitlements are unique per account and election.
- `voter_participation` records the account's participation and receipt, while `ballots` and `ballot_selections` contain no voter account identifier or participation foreign key. Submission must create participation and ballot rows in one database transaction; the unique participation constraint is the duplicate-vote gate.
- Ballot submissions and audit evidence are append-only in the initial migration. The application database role must not have permission to alter schema, disable triggers, or truncate these tables.
- OTPs, session tokens, reset tokens, and receipts are represented by digests. Store and deliver only the raw token at issuance time; never log it.
- Uploaded evidence is stored outside PostgreSQL; the database stores private storage keys and metadata.
- JSON election and result rules must be validated by server-side domain code. Do not treat client-supplied configuration or eligibility as authoritative.

Logical separation in one database is not a complete anonymity guarantee. Production ballot handling requires reviewed database privileges, narrowly scoped services, encryption/key management, audit controls, and an institutional privacy/security review.
