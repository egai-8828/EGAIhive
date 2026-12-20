# EGAI Hive — Database Lambda Service (`Node.js 22`)

Authenticated VPC database proxy for **EGAI Hive**, connecting Next.js SSR (AWS Amplify Hosting) to a private **AWS RDS PostgreSQL** instance without exposing RDS to the public internet and without requiring a NAT Gateway.

---

## Security Controls

- **Allowlisted Operations Only**: Only the explicit allowlisted operations in `src/validators.mjs` (`health`, `otp.*`, `reservations.complete`, `auth.*`, `invitations.*`, `portal.*`, `admin.*`) are accepted. Arbitrary SQL execution is rejected with `403 FORBIDDEN_OPERATION`.
- **HMAC-SHA256 + Anti-Replay Authentication**: Every request must include:
  - `X-Egai-Timestamp` (millisecond epoch, `±60s` skew window)
  - `X-Egai-Nonce` (16–128 chars, single-use TTL cache rejecting replays with `401 REPLAY_DETECTED`)
  - `X-Egai-Scope` (`app` or `admin`)
  - `X-Egai-Signature` (HMAC-SHA256 over `${timestamp}.${nonce}.${METHOD}.${path}.${scope}.${sha256(rawBody)}`)
- **Separated Administrative Scope**: `admin.overview`, `admin.updateUserStatus`, `admin.integrations.list`, and `admin.integrations.update` require `X-Egai-Scope: admin`, rejecting `app`-scoped requests with `403 ADMIN_SCOPE_REQUIRED`.
- **Request Limits & Timeouts**: Enforces `POST` only, `/` or `/invoke` path only, `64 KB` max body size (`413`), `5s` PG connect timeout, and `8s` statement/query timeout.
- **No PII or Secrets in Logs/Responses**: Structured JSON logs record only `requestId`, `operation`, `statusCode`, `code`, and `durationMs`. Database credentials and stack traces are never returned to callers.

---

## Packaging for AWS Lambda (`Node.js 22`)

```bash
cd services/database-lambda
npm install --omit=dev
npm run package
```

Deploy `dist.zip` to AWS Lambda:
- **Runtime**: `nodejs22.x`
- **Handler**: `src/handler.handler`
- **VPC**: Private RDS subnets + `sg-egai-lambda` (outbound TCP `5432` to `sg-egai-rds`)
- **Required Env Vars**:
  - `DATABASE_URL`
  - `DATABASE_LAMBDA_SECRET`
- **Optional Env Vars**:
  - `PG_POOL_MAX` (default `5`)
  - `PGSSLMODE` (`disable` only for local non-TLS Postgres; defaults to TLS `{ rejectUnauthorized: true }`)

---

## Running Local Tests

From the repository root (or inside `services/database-lambda` after `npm install`):

```bash
node --test services/database-lambda/test/lambda.test.mjs
```
