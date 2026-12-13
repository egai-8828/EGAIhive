# EGAI Hive — RDS PostgreSQL migration notes

## Current deployment facts

- The production application is Next.js 15 on AWS Amplify.
- API route handlers call `lib/store.ts` directly.
- `lib/store.ts` is currently synchronous and uses the `node:sqlite` API.
- `lib/db.ts` creates a local SQLite file and seeds demonstration records when the users table is empty.
- The RDS PostgreSQL instance is private. Do not make it publicly accessible.

## Required architecture decision

Do not create a placeholder Lambda that is not used by the application. A working Lambda integration requires either:
1. Moving the complete persistence/service layer behind authenticated Lambda operations and changing all Next.js API routes to call that service; or
2. Replacing the SQLite store with a PostgreSQL adapter and placing the Next.js server runtime inside a network path that can reach private RDS.

The current Amplify deployment's ability to reach this private RDS instance has not been established. Do not assume public internet reachability.

## Schema corrections

- Keep OTP expiry as BIGINT epoch milliseconds while the application uses Date.now().
- Include otp_rate_limits because the current store reads and writes it.
- Do not seed demo users in production.
- Keep database migrations additive and idempotent where possible.

## Safe rollout checklist

1. Confirm whether RDS contains user data before any migration or reset.
2. Apply schema only to an empty database or after a reviewed backup and migration plan.
3. Add a PostgreSQL driver and implement/test the complete store adapter, including transaction semantics, parameter placeholders, boolean values, and SQL aggregation differences.
4. Preserve the existing OTP, invite redemption, admin authorization, and session-signing behavior.
5. Use a stable SESSION_SECRET across deployments; do not generate a random process-local fallback in production.
6. Store database credentials only in the approved server-side secret configuration; never commit them or expose them to browser code.
7. Restrict RDS inbound TCP/5432 to the dedicated Lambda security group only.
8. Do not add NAT Gateway, RDS Proxy, Secrets Manager, or any other unapproved paid resource.
9. Keep Lambda Function URL authenticated. Do not expose an anonymous database proxy.
10. Run build, tests, and end-to-end checks before changing the live Amplify deployment.

## Current limitation

This branch contains the corrected PostgreSQL schema only. The application runtime is not yet migrated, and the live site is not yet connected to RDS. Do not merge or deploy this branch as a completed database integration.
