# EGAI Hive — AWS RDS PostgreSQL Migration & Deployment Guide

This document describes the database architecture, repeatable PostgreSQL migrations, VPC/Lambda topology, environment variables, testing, and manual AWS deployment steps for migrating EGAI Hive from local SQLite to **AWS RDS PostgreSQL** (`feature/rds-postgres-migration`).

---

## 1. Architecture Overview

EGAI Hive separates the public-facing Next.js SSR application (hosted on AWS Amplify) from the private AWS RDS PostgreSQL database via an authenticated **AWS Lambda database service** running inside the RDS VPC:

```text
Browser (Public)
  └─▶ Next.js SSR + API Routes (AWS Amplify Hosting)
        ├─▶ Meta WhatsApp Cloud API (outbound HTTPS from Amplify SSR; no VPC NAT needed)
        └─▶ Signed HTTPS POST (HMAC-SHA256 + timestamp + nonce + scope)
              └─▶ AWS Lambda Database Service (Node.js 22, Private RDS VPC Subnets)
                    └─▶ AWS RDS PostgreSQL (Private Subnets, Port 5432, TLS required)
```

### Key Architectural Choices

1. **Zero Silent SQLite Fallback**: `node:sqlite` has been completely removed. When neither `DATABASE_LAMBDA_URL` nor `DATABASE_URL` is configured, server routes fail explicitly with HTTP `503` (`DB_NOT_CONFIGURED`).
2. **No NAT Gateway Required**: The Lambda database service does not call Meta WhatsApp Cloud API or any public internet endpoint. Next.js SSR generates, hashes, and delivers the 6-digit OTP via WhatsApp (or Demo Mode) and stores only the salted HMAC hash in PostgreSQL via `otp.createChallenge`.
3. **Dual Transport Mode in Next.js (`lib/store.ts`)**:
   - **Recommended Production Mode (`DATABASE_LAMBDA_URL` + `DATABASE_LAMBDA_SECRET`)**: Next.js calls `services/database-lambda/` over HTTPS using signed requests.
   - **Direct Pool Mode (`DATABASE_URL` only)**: When `DATABASE_LAMBDA_URL` is unset and `DATABASE_URL` is set (e.g., local PostgreSQL or direct VPC access), Next.js connects via `pg.Pool` (`lib/db.ts`).

---

## 2. Database Schema & Repeatable Migrations

### Tables (`database/migrations/001_postgres_initial.sql`)

- `schema_migrations` — Tracks applied SQL migration filenames
- `users` — Accounts (`pending_reservation`, `verified_reservation`, `activated`, `suspended`)
- `reservations` — Verified early-access reservations linked to `users`
- `invitations` — Personal 3-slot invitation codes (`max_uses = 3`)
- `invitation_redemptions` — Audit log of redeemed invitations
- `integration_preferences` — Future integration preferences per user (`gmail`, `google_calendar`, `google_drive`, `microsoft_outlook`, `slack`, `notion`)
- `oauth_connections` — OAuth connection state placeholders (`not_connected` initially)
- `admin_users` — Hashed (`scrypt`) administrator accounts for first-run setup
- `otp_challenges` — Salted OTP hashes with consistent `TIMESTAMPTZ` `expires_at` & `consumed_at`
- `otp_rate_limits` — Per-phone OTP cooldown and sliding-window counters (`TIMESTAMPTZ`)

### Running Migrations Manually

The migration script is repeatable, wrapped in per-file transactions, and **never inserts demo data or drops existing data**:

```bash
DATABASE_URL="postgres://USER:PASSWORD@RDS_ENDPOINT:5432/egaihive?sslmode=require" \
  node database/migrate.mjs
```

> **Private RDS Note**: Because RDS stays private (never publicly exposed), run `node database/migrate.mjs` from an EC2/SSM bastion inside the RDS VPC, a VPC-attached CI runner, or a one-off VPC Lambda invocation.

---

## 3. AWS Infrastructure & Security Checklist (Manual Steps)

Do **not** create a public RDS instance, NAT Gateway, RDS Proxy, or Secrets Manager unless explicitly decided by your team. Use these exact manual configurations:

### A. Security Groups

1. **Lambda Security Group (`sg-egai-lambda`)**
   - Outbound: TCP `5432` -> `sg-egai-rds` (and DNS/HTTPS if needed by AWS runtime)
   - Inbound: None required
2. **RDS Security Group (`sg-egai-rds`)**
   - Inbound: TCP `5432` **only** from `sg-egai-lambda` (and optionally your bastion SG during migration)
   - Never allow `0.0.0.0/0` on port `5432`.

### B. AWS Lambda Configuration (`services/database-lambda/`)

- **Runtime**: Node.js 22.x
- **Handler**: `src/handler.handler`
- **VPC**: Attach to the same **private subnets** as RDS with `sg-egai-lambda`
- **Timeout**: `15 seconds`
- **Memory**: `256 MB` – `512 MB`
- **Pool Sizing**: Set `PG_POOL_MAX=5` (prevents Lambda concurrency spikes from exhausting RDS `max_connections`)
- **Function URL / API Gateway Note (Amplify SSR Trade-off)**:
  - Amplify Hosting SSR compute does not natively attach an easily customizable SigV4 signing identity across arbitrary Lambda Function URLs without extra IAM/STS wiring or API Gateway.
  - **Option 1 (Recommended with Function URL)**: Configure Lambda Function URL with `AuthType = NONE` at the AWS transport edge, relying on mandatory HTTPS TLS plus EGAI Hive's strict application-layer authentication (`DATABASE_LAMBDA_SECRET` HMAC-SHA256 signature over method + path + scope + SHA-256 body + `±60s` timestamp + single-use nonce replay cache + `admin` scope separation).
  - **Option 2 (Defense-in-Depth with API Gateway / SigV4)**: Place an HTTP API Gateway or `AWS_IAM` Function URL in front of the Lambda and sign requests with SigV4 from the Amplify SSR execution role, keeping `X-Egai-Signature` enabled.

---

## 4. Environment Variables

Never expose `DATABASE_URL`, `DATABASE_LAMBDA_SECRET`, or `SESSION_SECRET` with a `NEXT_PUBLIC_` prefix.

### Next.js / Amplify Hosting Environment Variables

| Variable | Required | Purpose |
| --- | --- | --- |
| `APP_URL` | Yes | Public site origin (`https://egaihive.amplify.app`) |
| `DATABASE_LAMBDA_URL` | Yes (Lambda mode) | HTTPS Function URL or API Gateway endpoint for `services/database-lambda` |
| `DATABASE_LAMBDA_SECRET` | Yes (Lambda mode) | Shared HMAC-SHA256 secret (`>= 32` random hex/base64 chars) matching Lambda env |
| `DATABASE_URL` | Direct PG mode only | PostgreSQL connection string if connecting without Lambda (`sslmode=require`) |
| `SESSION_SECRET` | Recommended | Persistent HMAC secret (`>= 32` chars) for user/admin sessions & OTP hashing across SSR instances |
| `ADMIN_PASSCODE` | Optional | Fixed admin console passcode (if omitted, `/admin` uses first-run `admin_users` setup) |
| `WHATSAPP_CLOUD_API_TOKEN` | Optional | Meta WhatsApp Cloud API token (Demo Mode runs if unset) |
| `WHATSAPP_PHONE_NUMBER_ID` | Optional | Meta WhatsApp phone number ID |
| `WHATSAPP_TEMPLATE_NAME` | Optional | Approved Meta OTP template name |

### AWS Lambda Environment Variables (`services/database-lambda`)

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | RDS PostgreSQL connection string (`postgres://user:pass@rds-host:5432/egaihive?sslmode=require`) |
| `DATABASE_LAMBDA_SECRET` | Yes | Identical shared HMAC-SHA256 secret (`>= 32` chars) |
| `PG_POOL_MAX` | Optional | Max connections per Lambda container (default `5`) |
| `PGSSLMODE` | Optional | Set `disable` only for local non-TLS test DBs; RDS uses `{ rejectUnauthorized: true }` by default |
| `ADMIN_PASSCODE` | Optional | Only needed if admin passcode check is delegated to Lambda rather than Next.js env |

---

## 5. Verification & Testing Commands

```bash
# TypeScript type-checking
npx tsc --noEmit

# Next.js domain + PostgreSQL store + Lambda client interoperability tests
npx --yes tsx --test lib/domain.test.ts lib/store.test.ts

# Standalone AWS Lambda security & PostgreSQL repository tests
node --test services/database-lambda/test/lambda.test.mjs

# Production lint and Next.js build
npm run lint
npm run build
```

> **Note on Test Scope**: Automated tests run against an in-memory PostgreSQL engine (`pg-mem` with transactional snapshot rollback) unless `TEST_DATABASE_URL` is explicitly targeted at a test PostgreSQL instance. Always verify live RDS connectivity by invoking the `health` operation after deploying the Lambda inside the RDS VPC.

---

## 6. Rollback Procedure

1. The `main` production branch and `https://egaihive.amplify.app/` remain untouched while work stays on `feature/rds-postgres-migration`.
2. If an issue is discovered after merging or deploying, roll back the Amplify deployment to the previous `main` commit.
3. Database migrations are additive (`CREATE TABLE IF NOT EXISTS`, `DO $$ ... CREATE TYPE ... END $$`) and preserve all existing RDS rows.
