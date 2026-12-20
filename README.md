# EGEI — Electron Web Experience

The existing Next.js application is being transitioned from the EGAI Hive early-access invitation portal into the public EGEI website and Electron workspace.

## Product surfaces
- Public bilingual EGEI landing page introducing Electron.
- Public email/password registration and login.
- Authenticated Electron workspace shell.
- Existing admin and PostgreSQL/Lambda infrastructure retained during the transition.

## Authentication and database
User registration stores a scrypt password hash in the `user_credentials` table. The application creates an active user and provisions their workspace records. Passwords are never stored in plaintext.

Before deploying this branch against the existing RDS database, apply all unapplied migrations (002 and 003 on an existing 001 database):

```bash
DATABASE_URL="postgres://..." node database/migrate.mjs
```

The migration runner automatically applies every unapplied SQL file in `database/migrations/` in filename order. Migration 002 makes legacy phone fields nullable and adds the email/password credential table. Migration 003 adds the admin-managed integration catalog and GitHub provider identifier. Neither migration deletes existing user or reservation data.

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

The admin integration catalog is available at `/admin/integrations`; enabling a provider does not yet establish OAuth connections or activate live provider tools. See `docs/INTEGRATIONS.md` for the connector security model.

The Electron model endpoint is intentionally not connected in this branch. The workspace clearly indicates that live inference is pending model deployment and integration testing; it does not fabricate assistant responses.
