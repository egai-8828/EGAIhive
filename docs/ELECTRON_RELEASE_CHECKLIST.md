# Electron release checklist

This branch is intentionally not deployed to production. Complete these steps in the target environment before enabling the new account features.

## 1. Database migration

1. Back up the PostgreSQL database.
2. Apply all unapplied migrations in filename order, including:
   - `002_email_password_accounts.sql`
   - `003_integration_catalog.sql`
   - `004_account_settings_and_conversations.sql`
3. Verify `user_settings` and `user_conversations` exist.
4. Confirm existing users, reservations and invitation data remain intact.

The migration runner at `database/migrate.mjs` applies pending SQL files and records them in its migration ledger. Do not manually drop or recreate existing tables.

## 2. Database Lambda

If production uses `DATABASE_LAMBDA_URL`, deploy the updated `services/database-lambda` code after reviewing the diff. Keep `DATABASE_LAMBDA_SECRET` private and unchanged unless a coordinated rotation is planned.

If the app uses `DATABASE_URL` directly, deploy the Next.js server with the new server-side operations and database connectivity.

## 3. Required application environment

- `SESSION_SECRET`: at least 32 random characters, stable across instances.
- Exactly one database path: `DATABASE_LAMBDA_URL` + `DATABASE_LAMBDA_SECRET`, or `DATABASE_URL`.
- Set database TLS verification on; do not disable certificate verification in production.

## 4. Before enabling provider integrations

Register a separate OAuth application for each provider, register exact callback URLs, choose least-privilege scopes, add secrets to the deployment secret manager, and complete security review. Follow `docs/INTEGRATIONS.md`. Do not expose credentials to the browser or commit them to Git.

## 5. Before connecting Electron inference

Deploy the trained model behind an authenticated inference endpoint. Add request timeouts, rate limits, per-user authorization, usage limits, structured error handling, and logging that excludes prompts/secrets where required. Pass the saved user context and custom instructions only after applying user privacy and retention rules. Validate tool calls server-side; never let model output execute arbitrary code or unrestricted URLs.

## 6. Validation

CI must pass:
- TypeScript
- Next.js production build
- Database Lambda regression tests

Then perform a staging smoke test for registration, login, profile edits, username uniqueness, custom instructions persistence, password change, account export, conversation create/load/delete, clear history, and password-confirmed account deletion.

## Current product boundaries

- Plans and subscriptions are intentionally excluded.
- Password reset email, MFA and remote session revocation need an identity/email service.
- Provider OAuth integrations are not live until credentials and adapters are configured.
- File upload/storage and model inference are not connected yet.
