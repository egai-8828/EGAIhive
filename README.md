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

- `app/` — Next.js App Router pages & API route handlers
  - `app/page.tsx` — Public Landing Page
  - `app/login/page.tsx` — WhatsApp OTP Login
  - `app/portal/page.tsx` — Activated User Portal (Integration Preferences & Invitation Program)
  - `app/invite/[code]/page.tsx` — Invitation Registration Page
  - `app/admin/page.tsx` — Protected Admin Console
  - `app/terms/page.tsx` & `app/privacy/page.tsx` — Legal Pages
  - `app/api/*` — REST API endpoints (OTP, Reservations, Login, Invitations, Portal, Admin)
- `lib/` — Core pure logic, SQLite store, WhatsApp Cloud API adapter, i18n dictionary
- `database/schema.sql` — PostgreSQL / Supabase production DDL schema (`users`, `reservations`, `invitations`, `invitation_redemptions`, `integration_preferences`, `oauth_connections`, `admin_users`, `otp_challenges`)

---

## Setup & Environment Variables

1. Install dependencies and run the development server:
   ```bash
   npm install
   npm run dev
   ```

2. Configure environment variables (see `.env.example` for all placeholders):
   - `ADMIN_PASSCODE` *(optional)*: When set, administrators sign in using this passcode. When unset, `/admin` renders a one-time **First-Run Admin Setup** form that hashes and locks the administrator credentials in the database.
   - `WHATSAPP_CLOUD_API_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_TEMPLATE_NAME` *(optional)*: Meta WhatsApp Cloud API credentials. When unset, OTP flows run in clearly labeled **Development / Demo Mode** so testers can verify flows without fake delivery claims.
   - `DATABASE_URL` *(optional)*: Connection string for migrating to PostgreSQL / Supabase using `database/schema.sql`.

3. Run unit and store tests:
   ```bash
   npx --yes tsx --test lib/domain.test.ts lib/store.test.ts
   ```
