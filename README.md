# EGAI Hive — Early Access & Invitation Portal

> **Tagline:** Your AI. Your Data. Your Choice.

This Next.js (App Router) + TypeScript application implements the **EGAI Hive Early Access & Invitation Portal**, strictly scoped to:
1. Public bilingual landing page (English LTR + Arabic RTL)
2. Early access reservation with WhatsApp 6-digit OTP verification
3. Gated login page (`activated`, `verified_reservation`/`pending_reservation`, `suspended`)
4. Activated User Portal (future integration preferences + strict 3-slot personal invitation link)
5. Direct invitation landing & registration (`/invite/[code]`)
6. Protected Admin Console (`/admin`)

---

## Project Structure

- `app/` — Next.js App Router pages & REST API route handlers (`app/api/*`)
- `lib/` — Domain logic (`domain.ts`), PostgreSQL & Lambda transport (`db.ts`, `lambda-client.ts`, `pg-store.ts`, `store.ts`), WhatsApp Cloud API adapter (`whatsapp.ts`), and i18n dictionary
- `database/` — Canonical PostgreSQL DDL (`schema.sql`), repeatable migrations (`migrations/001_postgres_initial.sql`, `migrate.mjs`), and AWS deployment guide (`RDS-DEPLOYMENT.md`)
- `services/database-lambda/` — Standalone Node.js 22 AWS Lambda database service for private RDS VPC access

---

## Setup & Environment Variables

1. Install dependencies:
   ```bash
   npm install
   ```

2. Configure environment variables (see `.env.example` for all placeholders):
   - **Database (required — no SQLite fallback):**
     - `DATABASE_LAMBDA_URL` + `DATABASE_LAMBDA_SECRET` *(recommended for Amplify SSR -> VPC Lambda -> RDS)*, **or**
     - `DATABASE_URL` *(direct PostgreSQL connection string for local dev or direct VPC access)*
   - `SESSION_SECRET` *(recommended >= 32 chars)* — Persistent HMAC key for OTP hashing and session tokens.
   - `ADMIN_PASSCODE` *(optional)* — Fixed admin passcode; when unset, `/admin` offers a one-time First-Run Admin Setup stored in `admin_users`.
   - `WHATSAPP_CLOUD_API_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TEMPLATE_NAME` *(optional)* — Meta WhatsApp Cloud API credentials. When unset, OTP flows run in clearly labeled **Development / Demo Mode**.

3. Apply PostgreSQL migrations:
   ```bash
   DATABASE_URL="postgres://..." node database/migrate.mjs
   ```

4. Run verification checks:
   ```bash
   npx tsc --noEmit
   npx --yes tsx --test lib/domain.test.ts lib/store.test.ts
   node --test services/database-lambda/test/lambda.test.mjs
   npm run build
   ```

See `database/RDS-DEPLOYMENT.md` and `services/database-lambda/README.md` for full AWS RDS, VPC, and Lambda deployment instructions.
