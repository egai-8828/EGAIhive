# EGEI — Electron Web Experience

The existing Next.js application is being transitioned from the EGAI Hive early-access invitation portal into the public EGEI website and Electron workspace.

## Product surfaces
- Public bilingual EGEI landing page introducing Electron.
- Public email/password registration and login.
- Authenticated Electron workspace shell.
- Existing admin and PostgreSQL/Lambda infrastructure retained during the transition.

## Authentication and database
User registration stores a scrypt password hash in the `user_credentials` table. The application creates an active user and provisions their workspace records. Passwords are never stored in plaintext.

Before deploying this branch against the existing RDS database, apply the additive migration:

```bash
DATABASE_URL="postgres://..." node database/migrate.mjs
```

Ensure the migration runner includes `database/migrations/002_email_password_accounts.sql` (or apply that SQL once through the approved database migration process). The migration makes legacy phone fields nullable and adds the credential table and a case-insensitive unique email index. It does not delete existing user or reservation data.

## Environment
- `DATABASE_LAMBDA_URL` and `DATABASE_LAMBDA_SECRET`, or `DATABASE_URL`.
- `SESSION_SECRET` (at least 32 random characters).
- Existing admin configuration remains separate.

## Verification
```bash
npx tsc --noEmit
npm run lint
npm run build
node --test services/database-lambda/test/lambda.test.mjs
```

The Electron model endpoint is intentionally not connected in this branch. The workspace clearly indicates that live inference is pending model deployment and integration testing; it does not fabricate assistant responses.
