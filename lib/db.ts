import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import { INTEGRATION_PROVIDERS } from './domain';

const globalForDb = globalThis as unknown as {
  __egaiHiveDb?: DatabaseSync;
  __egaiHiveDbPath?: string;
  __egaiHiveSessionSecret?: string;
};

export function getSessionSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  if (!globalForDb.__egaiHiveSessionSecret) {
    globalForDb.__egaiHiveSessionSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalForDb.__egaiHiveSessionSecret;
}

export function getDatabase(customPath?: string): DatabaseSync {
  const resolvedPath =
    customPath ||
    process.env.EGAI_DB_PATH ||
    path.join(process.cwd(), 'data', 'egai-hive.db');

  if (globalForDb.__egaiHiveDb && globalForDb.__egaiHiveDbPath === resolvedPath) {
    return globalForDb.__egaiHiveDb;
  }

  if (resolvedPath !== ':memory:') {
    fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
  }

  const db = new DatabaseSync(resolvedPath);
  db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec('PRAGMA busy_timeout = 5000;');

  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      full_name TEXT NOT NULL,
      country_code TEXT NOT NULL,
      country_name TEXT NOT NULL,
      phone_e164 TEXT NOT NULL UNIQUE,
      email TEXT,
      status TEXT NOT NULL DEFAULT 'pending_reservation' CHECK (status IN ('pending_reservation', 'verified_reservation', 'activated', 'suspended')),
      invited_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL,
      activated_at TEXT,
      updated_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS reservations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      full_name TEXT NOT NULL,
      country_code TEXT NOT NULL,
      country_name TEXT NOT NULL,
      phone_e164 TEXT NOT NULL UNIQUE,
      email TEXT,
      status TEXT NOT NULL DEFAULT 'verified_reservation' CHECK (status IN ('pending_reservation', 'verified_reservation', 'activated', 'suspended')),
      otp_verified_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS invitations (
      id TEXT PRIMARY KEY,
      owner_user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      code TEXT NOT NULL UNIQUE,
      max_uses INTEGER NOT NULL DEFAULT 3 CHECK (max_uses = 3),
      used_count INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0 AND used_count <= max_uses),
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'exhausted')),
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS invitation_redemptions (
      id TEXT PRIMARY KEY,
      invitation_id TEXT NOT NULL REFERENCES invitations(id) ON DELETE CASCADE,
      invited_user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      redeemed_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS integration_preferences (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      provider TEXT NOT NULL CHECK (provider IN ('gmail', 'google_calendar', 'google_drive', 'microsoft_outlook', 'slack', 'notion')),
      selected INTEGER NOT NULL DEFAULT 0 CHECK (selected IN (0, 1)),
      updated_at TEXT NOT NULL,
      UNIQUE (user_id, provider)
    );

    CREATE TABLE IF NOT EXISTS oauth_connections (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      provider TEXT NOT NULL CHECK (provider IN ('gmail', 'google_calendar', 'google_drive', 'microsoft_outlook', 'slack', 'notion')),
      status TEXT NOT NULL DEFAULT 'not_connected' CHECK (status IN ('not_connected', 'pending', 'connected', 'revoked')),
      scopes TEXT,
      connected_at TEXT,
      updated_at TEXT NOT NULL,
      UNIQUE (user_id, provider)
    );

    CREATE TABLE IF NOT EXISTS admin_users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'admin',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS otp_challenges (
      id TEXT PRIMARY KEY,
      phone_e164 TEXT NOT NULL,
      purpose TEXT NOT NULL CHECK (purpose IN ('reservation', 'login', 'invite')),
      code_hash TEXT NOT NULL,
      salt TEXT NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      expires_at INTEGER NOT NULL,
      consumed_at TEXT,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS otp_rate_limits (
      phone_e164 TEXT PRIMARY KEY,
      window_start_ms INTEGER NOT NULL,
      last_sent_ms INTEGER NOT NULL,
      request_count INTEGER NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_users_status ON users(status);
    CREATE INDEX IF NOT EXISTS idx_invitations_code ON invitations(code);
    CREATE INDEX IF NOT EXISTS idx_otp_phone_purpose ON otp_challenges(phone_e164, purpose);
  `);

  seedInitialRecords(db);

  globalForDb.__egaiHiveDb = db;
  globalForDb.__egaiHiveDbPath = resolvedPath;
  return db;
}

function seedInitialRecords(db: DatabaseSync): void {
  const countRow = db.prepare('SELECT COUNT(*) as total FROM users').get() as
    | { total: number }
    | undefined;
  if (countRow && Number(countRow.total) > 0) {
    return;
  }

  const now = new Date();
  const daysAgo = (d: number) =>
    new Date(now.getTime() - d * 86_400_000).toISOString();

  const u1 = 'usr_founder_amira';
  const u2 = 'usr_invited_tariq';
  const u3 = 'usr_reserved_nadia';
  const u4 = 'usr_suspended_omar';

  db.exec('BEGIN IMMEDIATE;');
  try {
    const insertUser = db.prepare(`
      INSERT INTO users (id, full_name, country_code, country_name, phone_e164, email, status, invited_by_user_id, created_at, activated_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    insertUser.run(
      u1,
      'Amira El-Sayed',
      '+20',
      'Egypt',
      '+201001112233',
      'amira.elsayed@example.com',
      'activated',
      null,
      daysAgo(14),
      daysAgo(13),
      daysAgo(13)
    );
    insertUser.run(
      u2,
      'Tariq Al-Harbi',
      '+966',
      'Saudi Arabia',
      '+966501112233',
      'tariq.harbi@example.com',
      'activated',
      u1,
      daysAgo(8),
      daysAgo(8),
      daysAgo(8)
    );
    insertUser.run(
      u3,
      'Nadia Haddad',
      '+971',
      'United Arab Emirates',
      '+971501112233',
      'nadia.haddad@example.com',
      'verified_reservation',
      null,
      daysAgo(4),
      null,
      daysAgo(4)
    );
    insertUser.run(
      u4,
      'Omar Farouk',
      '+20',
      'Egypt',
      '+201112223344',
      null,
      'suspended',
      null,
      daysAgo(10),
      daysAgo(9),
      daysAgo(2)
    );

    const insertReservation = db.prepare(`
      INSERT INTO reservations (id, user_id, full_name, country_code, country_name, phone_e164, email, status, otp_verified_at, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertReservation.run(
      'res_founder_amira',
      u1,
      'Amira El-Sayed',
      '+20',
      'Egypt',
      '+201001112233',
      'amira.elsayed@example.com',
      'activated',
      daysAgo(14),
      daysAgo(14)
    );
    insertReservation.run(
      'res_reserved_nadia',
      u3,
      'Nadia Haddad',
      '+971',
      'United Arab Emirates',
      '+971501112233',
      'nadia.haddad@example.com',
      'verified_reservation',
      daysAgo(4),
      daysAgo(4)
    );
    insertReservation.run(
      'res_suspended_omar',
      u4,
      'Omar Farouk',
      '+20',
      'Egypt',
      '+201112223344',
      null,
      'suspended',
      daysAgo(10),
      daysAgo(10)
    );

    const insertInvite = db.prepare(`
      INSERT INTO invitations (id, owner_user_id, code, max_uses, used_count, status, created_at)
      VALUES (?, ?, ?, 3, ?, ?, ?)
    `);
    insertInvite.run('inv_amira', u1, 'HIVE-DEMO-2026', 1, 'active', daysAgo(13));
    insertInvite.run('inv_tariq', u2, 'HIVE-TARIQ-03', 0, 'active', daysAgo(8));

    db.prepare(
      `INSERT INTO invitation_redemptions (id, invitation_id, invited_user_id, redeemed_at) VALUES (?, ?, ?, ?)`
    ).run('red_tariq_1', 'inv_amira', u2, daysAgo(8));

    const insertPref = db.prepare(`
      INSERT INTO integration_preferences (id, user_id, provider, selected, updated_at)
      VALUES (?, ?, ?, ?, ?)
    `);
    const insertOauth = db.prepare(`
      INSERT INTO oauth_connections (id, user_id, provider, status, scopes, connected_at, updated_at)
      VALUES (?, ?, ?, 'not_connected', NULL, NULL, ?)
    `);

    for (const provider of INTEGRATION_PROVIDERS) {
      const selectedAmira = provider === 'gmail' || provider === 'google_calendar' ? 1 : 0;
      insertPref.run(`pref_${u1}_${provider}`, u1, provider, selectedAmira, daysAgo(5));
      insertOauth.run(`oauth_${u1}_${provider}`, u1, provider, daysAgo(5));

      insertPref.run(`pref_${u2}_${provider}`, u2, provider, provider === 'slack' ? 1 : 0, daysAgo(3));
      insertOauth.run(`oauth_${u2}_${provider}`, u2, provider, daysAgo(3));
    }

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }
}
