-- Add email/password accounts without deleting legacy early-access records.
ALTER TABLE users ALTER COLUMN phone_e164 DROP NOT NULL;
ALTER TABLE users ALTER COLUMN country_code DROP NOT NULL;
ALTER TABLE users ALTER COLUMN country_name DROP NOT NULL;
CREATE TABLE IF NOT EXISTS user_credentials (user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,password_hash TEXT NOT NULL,created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW());
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_unique_lower ON users (LOWER(email)) WHERE email IS NOT NULL;
