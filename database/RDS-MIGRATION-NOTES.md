# EGAI Hive — RDS PostgreSQL migration notes

## Current application and database facts

- The application source is Next.js 15 on branch `main`; its API routes call `lib/store.ts` directly.
- `lib/store.ts` is synchronous and depends on `node:sqlite`; `lib/db.ts` creates a local SQLite file.
- SQLite auto-seeds demonstration accounts when its users table is empty. Those records must not be copied into production.
- RDS `egai-hive-db` is PostgreSQL 17 and private. Keep it private.
- The corrected PostgreSQL DDL is in `database/schema.sql`; the app runtime does not yet use it.

## Network and hosting preflight

- The AWS identity checked for this work is account `591463838172`.
- Amplify Hosting `ListApps` returned no apps in any successfully queried region, including `us-east-1`.
- The account does contain roles named `AmplifyGen3Execution-egaihive-preview-32c2` and `AmplifyGen3Execution-egaihive-production-7cc3`. Their trust principal is `amplifygen3.amazonaws.com`, and each currently has the broad AWS-managed `PowerUserAccess` policy. They are not verified Amplify Hosting SSR compute roles. Do not repurpose them or attach new permissions without confirming their ownership and use.
- An Amplify SSR Compute role grants AWS API permissions; it does not by itself prove private VPC network reachability to RDS.
- The deployed hostname `egaihive.amplify.app` could not be matched to an Amplify Hosting app in the AWS account currently connected to this workflow. Do not assume this account can configure the live site's compute role.

## Architecture direction

Do not create a placeholder Lambda that is not used by the application. Since the RDS instance is private and the Next.js app currently runs on Amplify Hosting, the safe candidate is a real Lambda data service attached to the RDS VPC, with a private database security-group rule and authenticated invocation from the server runtime.

Before provisioning, confirm the hosting app/account and a server-side caller identity. If the Amplify app belongs to another AWS account or cannot use the required IAM role, stop and agree on a supported authenticated integration path. Never make RDS public to work around this.

A working Lambda integration requires moving the complete data/service layer behind authenticated Lambda operations and changing every Next.js API route to call that service. Do not duplicate business logic across the Next.js app and Lambda.

## Schema corrections

- Keep OTP expiry as BIGINT epoch milliseconds while the current code uses Date.now().
- Include `otp_rate_limits`, which the current store reads and writes.
- Do not seed demo users in production.
- Keep migrations additive and idempotent where possible.

## Safe rollout checklist

1. Confirm which AWS account and region own the live Amplify app, and identify its actual SSR compute role.
2. Confirm whether the RDS database contains user data before any migration or reset.
3. Apply schema only to an empty database or after a reviewed backup and migration plan.
4. Add a PostgreSQL driver and implement/test the complete store service, including transaction semantics, placeholders, boolean values, and SQL aggregation differences.
5. Preserve OTP, invite redemption, admin authorization, and session-signing behavior.
6. Require a stable SESSION_SECRET across deployments; do not generate a random process-local fallback in production.
7. Store DB credentials only in approved server-side configuration; never commit them or expose them to browser code.
8. Restrict RDS inbound TCP/5432 to the dedicated Lambda security group only.
9. Do not add NAT Gateway, RDS Proxy, Secrets Manager, or any other unapproved paid resource.
10. Keep the Lambda Function URL authenticated (AWS_IAM if the server runtime has the required role and SigV4 signing).
11. Run build, unit tests, migration tests, and end-to-end checks before changing live traffic.

## Current status

This branch contains the corrected PostgreSQL schema and migration notes. The runtime is not yet migrated, no Lambda or additional AWS resources have been created, and the live site is not connected to RDS. Do not merge or deploy this branch as a completed database integration.
