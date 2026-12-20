import crypto from 'node:crypto';
import { PoolClientLike, PoolLike, withPgTransaction } from './db';
import {
  AccountStatus,
  INTEGRATION_PROVIDERS,
  IntegrationProvider,
  OTP_COOLDOWN_MS,
  OTP_EXPIRY_MS,
  OTP_MAX_ATTEMPTS,
  OTP_MAX_REQUESTS_PER_WINDOW,
  OTP_WINDOW_MS,
  constantTimeEqualString,
  evaluateInvitationState,
  generateInviteCode,
  hashPassword,
  verifyPassword,
} from './domain';

export class PgRepositoryError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 400, code = 'BAD_REQUEST') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function toIso(value: unknown): string {
  if (!value) return new Date(0).toISOString();
  if (value instanceof Date) return value.toISOString();
  return new Date(String(value)).toISOString();
}

function toNullableIso(value: unknown): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  return new Date(String(value)).toISOString();
}

function assertNonEmptyString(val: unknown, field: string, maxLen = 256): string {
  if (typeof val !== 'string' || val.trim().length === 0 || val.length > maxLen) {
    throw new PgRepositoryError(`Invalid or missing field: ${field}.`, 400, 'VALIDATION_ERROR');
  }
  return val.trim();
}

function assertE164(val: unknown, field = 'phoneE164'): string {
  const s = assertNonEmptyString(val, field, 20);
  if (!/^\+[1-9]\d{7,14}$/.test(s)) {
    throw new PgRepositoryError(`Invalid E.164 phone format for ${field}.`, 400, 'VALIDATION_ERROR');
  }
  return s;
}

function assertPurpose(val: unknown): 'reservation' | 'login' | 'invite' {
  const s = assertNonEmptyString(val, 'purpose', 20);
  if (s !== 'reservation' && s !== 'login' && s !== 'invite') {
    throw new PgRepositoryError('Invalid verification purpose.', 400, 'VALIDATION_ERROR');
  }
  return s;
}

function assertOptionalEmail(val: unknown): string | null {
  if (val === undefined || val === null || val === '') return null;
  if (typeof val !== 'string' || val.length > 160) {
    throw new PgRepositoryError('Invalid email address.', 400, 'VALIDATION_ERROR');
  }
  const normalized = val.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized)) {
    throw new PgRepositoryError('Invalid email address.', 400, 'VALIDATION_ERROR');
  }
  return normalized;
}

function assertProvider(val: unknown): IntegrationProvider {
  const s = assertNonEmptyString(val, 'provider', 32);
  if (!INTEGRATION_PROVIDERS.includes(s as IntegrationProvider)) {
    throw new PgRepositoryError('Unsupported integration provider.', 400, 'INVALID_PROVIDER');
  }
  return s as IntegrationProvider;
}

function mapUserRow(row: Record<string, unknown>) {
  return {
    id: String(row.id),
    fullName: String(row.full_name),
    countryCode: row.country_code ? String(row.country_code) : '',
    countryName: row.country_name ? String(row.country_name) : '',
    phoneE164: row.phone_e164 ? String(row.phone_e164) : '',
    email: row.email ? String(row.email) : null,
    status: String(row.status) as AccountStatus,
    invitedByUserId: row.invited_by_user_id ? String(row.invited_by_user_id) : null,
    createdAt: toIso(row.created_at),
    activatedAt: toNullableIso(row.activated_at),
    updatedAt: toIso(row.updated_at),
  };
}

async function ensureUserProvisioned(
  client: PoolClientLike,
  userId: string
): Promise<void> {
  const existingInv = await client.query(
    'SELECT id FROM invitations WHERE owner_user_id = $1',
    [userId]
  );

  if ((existingInv.rowCount ?? 0) === 0) {
    let code = generateInviteCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      const collision = await client.query(
        'SELECT id FROM invitations WHERE code = $1',
        [code]
      );
      if ((collision.rowCount ?? 0) === 0) break;
      code = generateInviteCode();
    }

    await client.query(
      `INSERT INTO invitations (id, owner_user_id, code, max_uses, used_count, status, created_at)
       VALUES ($1, $2, $3, 3, 0, 'active', NOW())
       ON CONFLICT (owner_user_id) DO NOTHING`,
      [`inv_${crypto.randomUUID()}`, userId, code]
    );
  }

  for (const provider of INTEGRATION_PROVIDERS) {
    await client.query(
      `INSERT INTO integration_preferences (id, user_id, provider, selected, updated_at)
       VALUES ($1, $2, $3::integration_provider, FALSE, NOW())
       ON CONFLICT (user_id, provider) DO NOTHING`,
      [`pref_${userId}_${provider}`, userId, provider]
    );

    await client.query(
      `INSERT INTO oauth_connections (id, user_id, provider, status, scopes, connected_at, updated_at)
       VALUES ($1, $2, $3::integration_provider, 'not_connected', NULL, NULL, NOW())
       ON CONFLICT (user_id, provider) DO NOTHING`,
      [`oauth_${userId}_${provider}`, userId, provider]
    );
  }
}

async function ensureUserWorkspace(client: PoolClientLike, userId: string): Promise<void> {
  for (const provider of INTEGRATION_PROVIDERS) {
    await client.query("INSERT INTO integration_preferences (id,user_id,provider,selected,updated_at) VALUES ($1,$2,$3::integration_provider,FALSE,NOW()) ON CONFLICT (user_id,provider) DO NOTHING", ['pref_'+userId+'_'+provider,userId,provider]);
    await client.query("INSERT INTO oauth_connections (id,user_id,provider,status,scopes,connected_at,updated_at) VALUES ($1,$2,$3::integration_provider,'not_connected',NULL,NULL,NOW()) ON CONFLICT (user_id,provider) DO NOTHING", ['oauth_'+userId+'_'+provider,userId,provider]);
  }
}

async function consumeChallengeAtomic(
  client: PoolClientLike,
  challengeId: string,
  phoneE164: string,
  purpose: 'reservation' | 'login' | 'invite'
): Promise<void> {
  const existingRes = await client.query<{
    id: string;
    phone_e164: string;
    purpose: string;
    attempts: number;
    expires_at: string | Date;
    consumed_at: string | Date | null;
  }>(
    `SELECT id, phone_e164, purpose, attempts, expires_at, consumed_at
     FROM otp_challenges
     WHERE id = $1
     FOR UPDATE`,
    [challengeId]
  );

  if ((existingRes.rowCount ?? 0) === 0) {
    throw new PgRepositoryError(
      'Verification session not found. Please request a new code.',
      400,
      'OTP_NOT_FOUND'
    );
  }

  const row = existingRes.rows[0];
  if (row.phone_e164 !== phoneE164 || row.purpose !== purpose) {
    throw new PgRepositoryError(
      'Verification session not found. Please request a new code.',
      400,
      'OTP_NOT_FOUND'
    );
  }
  if (row.consumed_at) {
    throw new PgRepositoryError(
      'This verification code has already been used. Please request a new one.',
      400,
      'OTP_CONSUMED'
    );
  }
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    throw new PgRepositoryError(
      'Verification code expired. Please request a new code.',
      400,
      'OTP_EXPIRED'
    );
  }
  if (Number(row.attempts) >= OTP_MAX_ATTEMPTS) {
    throw new PgRepositoryError(
      'Maximum verification attempts exceeded. Please request a new code.',
      429,
      'OTP_LOCKED'
    );
  }

  const consumeRes = await client.query(
    `UPDATE otp_challenges
     SET consumed_at = NOW()
     WHERE id = $1 AND consumed_at IS NULL
     RETURNING id`,
    [challengeId]
  );

  if ((consumeRes.rowCount ?? 0) !== 1) {
    throw new PgRepositoryError(
      'This verification code has already been used. Please request a new one.',
      400,
      'OTP_CONSUMED'
    );
  }
}

export async function executePgOperation(
  pool: PoolLike,
  operation: string,
  payload: Record<string, unknown>,
  env: NodeJS.ProcessEnv = process.env
): Promise<unknown> {
  switch (operation) {
    case 'auth.register': {
      const name = assertNonEmptyString(payload.name, 'name', 80);
      const email = assertNonEmptyString(payload.email, 'email', 160).toLowerCase();
      const passwordHash = assertNonEmptyString(payload.passwordHash, 'passwordHash', 256);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new PgRepositoryError('Enter a valid email address.', 400, 'VALIDATION_ERROR');
      return withPgTransaction(pool, async (client) => {
        const exists = await client.query('SELECT user_id FROM user_credentials WHERE LOWER(email) = $1', [email]);
        if ((exists.rowCount ?? 0) > 0) throw new PgRepositoryError('An account with this email already exists.', 409, 'EMAIL_IN_USE');
        const userId = 'usr_' + crypto.randomUUID();
        await client.query("INSERT INTO users (id, full_name, country_code, country_name, phone_e164, email, status, created_at, activated_at, updated_at) VALUES ($1,$2,NULL,NULL,NULL,$3,'activated',NOW(),NOW(),NOW())", [userId, name, email]);
        await client.query('INSERT INTO user_credentials (user_id, email, password_hash) VALUES ($1,$2,$3)', [userId, email, passwordHash]);
        await ensureUserWorkspace(client, userId);
        const row = await client.query('SELECT id,full_name,country_code,country_name,phone_e164,email,status::text AS status,invited_by_user_id,created_at,activated_at,updated_at FROM users WHERE id=$1',[userId]);
        return { user: mapUserRow(row.rows[0]) };
      });
    }
    case 'auth.loginWithPassword': {
      const email = assertNonEmptyString(payload.email, 'email', 160).toLowerCase();
      const password = typeof payload.password === 'string' ? payload.password : '';
      const res = await pool.query("SELECT u.id,u.full_name,u.country_code,u.country_name,u.phone_e164,u.email,u.status::text AS status,u.invited_by_user_id,u.created_at,u.activated_at,u.updated_at,c.password_hash FROM users u JOIN user_credentials c ON c.user_id=u.id WHERE LOWER(c.email)=$1", [email]);
      const row = (res.rowCount ?? 0) > 0 ? res.rows[0] : null;
      if (!row || !verifyPassword(password, String(row.password_hash))) throw new PgRepositoryError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
      if (row.status === 'suspended') throw new PgRepositoryError('This account has been suspended.', 403, 'ACCOUNT_SUSPENDED');
      return { user: mapUserRow(row) };
    }

    case 'health': {
      const res = await pool.query<{ server_time: Date | string }>('SELECT NOW() AS server_time');
      return {
        ok: true,
        database: 'postgresql',
        serverTime: toIso(res.rows[0]?.server_time ?? new Date()),
      };
    }

    case 'otp.createChallenge': {
      const purpose = assertPurpose(payload.purpose);
      const phoneE164 = assertE164(payload.phoneE164);
      const codeHash = assertNonEmptyString(payload.codeHash, 'codeHash', 128);
      const salt = assertNonEmptyString(payload.salt, 'salt', 128);
      const inviteCode =
        typeof payload.inviteCode === 'string'
          ? payload.inviteCode.trim().toUpperCase()
          : '';

      return withPgTransaction(pool, async (client) => {
        if (purpose === 'reservation') {
          const existing = await client.query<{ id: string; status: string }>(
            'SELECT id, status::text AS status FROM users WHERE phone_e164 = $1',
            [phoneE164]
          );
          if (
            (existing.rowCount ?? 0) > 0 &&
            existing.rows[0].status !== 'pending_reservation'
          ) {
            throw new PgRepositoryError(
              'This WhatsApp number is already registered with EGAI Hive.',
              409,
              'DUPLICATE_PHONE'
            );
          }
        }

        if (purpose === 'invite') {
          if (!inviteCode) {
            throw new PgRepositoryError('Invitation code is required.', 400, 'VALIDATION_ERROR');
          }
          const invRes = await client.query<{
            id: string;
            max_uses: number;
            used_count: number;
            status: string;
          }>(
            'SELECT id, max_uses, used_count, status::text AS status FROM invitations WHERE code = $1',
            [inviteCode]
          );
          if ((invRes.rowCount ?? 0) === 0) {
            throw new PgRepositoryError(
              'Invitation link is invalid or does not exist.',
              404,
              'INVITE_NOT_FOUND'
            );
          }
          const inv = invRes.rows[0];
          if (inv.status !== 'active' || Number(inv.used_count) >= Number(inv.max_uses)) {
            throw new PgRepositoryError(
              'This invitation link has already been used 3 times and is no longer active.',
              409,
              'INVITE_EXHAUSTED'
            );
          }
          const existing = await client.query(
            'SELECT id FROM users WHERE phone_e164 = $1',
            [phoneE164]
          );
          if ((existing.rowCount ?? 0) > 0) {
            throw new PgRepositoryError(
              'This WhatsApp number is already registered with EGAI Hive.',
              409,
              'DUPLICATE_PHONE'
            );
          }
        }

        if (purpose === 'login') {
          const existing = await client.query(
            'SELECT id FROM users WHERE phone_e164 = $1',
            [phoneE164]
          );
          if ((existing.rowCount ?? 0) === 0) {
            throw new PgRepositoryError(
              'No reservation or account found for this WhatsApp number.',
              404,
              'ACCOUNT_NOT_FOUND'
            );
          }
        }

        const nowMs = Date.now();
        const rateRes = await client.query<{
          window_start_at: string | Date;
          last_sent_at: string | Date;
          request_count: number;
        }>(
          'SELECT window_start_at, last_sent_at, request_count FROM otp_rate_limits WHERE phone_e164 = $1 FOR UPDATE',
          [phoneE164]
        );
        const rateRow = (rateRes.rowCount ?? 0) > 0 ? rateRes.rows[0] : null;
        const lastSentMs = rateRow ? new Date(rateRow.last_sent_at).getTime() : null;
        const windowStartMs = rateRow ? new Date(rateRow.window_start_at).getTime() : null;
        const reqCount = rateRow ? Number(rateRow.request_count) : 0;

        if (lastSentMs !== null && nowMs - lastSentMs < OTP_COOLDOWN_MS) {
          const retryAfterSec = Math.ceil((OTP_COOLDOWN_MS - (nowMs - lastSentMs)) / 1000);
          throw new PgRepositoryError(
            `Too many verification requests. Please wait ${retryAfterSec} seconds before requesting another code.`,
            429,
            'RATE_LIMITED'
          );
        }

        const resetWindow = windowStartMs === null || nowMs - windowStartMs >= OTP_WINDOW_MS;
        if (!resetWindow && reqCount >= OTP_MAX_REQUESTS_PER_WINDOW) {
          const retryAfterSec = Math.ceil((OTP_WINDOW_MS - (nowMs - windowStartMs)) / 1000);
          throw new PgRepositoryError(
            `Too many verification requests. Please wait ${retryAfterSec} seconds before requesting another code.`,
            429,
            'RATE_LIMITED'
          );
        }

        await client.query(
          `UPDATE otp_challenges
           SET consumed_at = NOW()
           WHERE phone_e164 = $1 AND purpose = $2 AND consumed_at IS NULL`,
          [phoneE164, purpose]
        );

        const challengeId = `otp_${crypto.randomUUID()}`;
        const expiresAt = new Date(nowMs + OTP_EXPIRY_MS).toISOString();

        await client.query(
          `INSERT INTO otp_challenges (id, phone_e164, purpose, code_hash, salt, attempts, expires_at, consumed_at, created_at)
           VALUES ($1, $2, $3, $4, $5, 0, $6::timestamptz, NULL, NOW())`,
          [challengeId, phoneE164, purpose, codeHash, salt, expiresAt]
        );

        const nextWindowStart =
          resetWindow || !rateRow
            ? new Date(nowMs).toISOString()
            : new Date(windowStartMs).toISOString();
        const nextCount = resetWindow || !rateRow ? 1 : reqCount + 1;

        await client.query(
          `INSERT INTO otp_rate_limits (phone_e164, window_start_at, last_sent_at, request_count)
           VALUES ($1, $2::timestamptz, $3::timestamptz, $4)
           ON CONFLICT (phone_e164) DO UPDATE SET
             window_start_at = EXCLUDED.window_start_at,
             last_sent_at = EXCLUDED.last_sent_at,
             request_count = EXCLUDED.request_count`,
          [phoneE164, nextWindowStart, new Date(nowMs).toISOString(), nextCount]
        );

        return {
          challengeId,
          phoneE164,
          expiresInSeconds: Math.floor(OTP_EXPIRY_MS / 1000),
        };
      });
    }

    case 'otp.getChallenge': {
      const challengeId = assertNonEmptyString(payload.challengeId, 'challengeId', 80);
      const phoneE164 = assertE164(payload.phoneE164);
      const purpose = assertPurpose(payload.purpose);

      const res = await pool.query<{
        id: string;
        phone_e164: string;
        purpose: string;
        code_hash: string;
        salt: string;
        attempts: number;
        expires_at: string | Date;
        consumed_at: string | Date | null;
      }>(
        `SELECT id, phone_e164, purpose, code_hash, salt, attempts, expires_at, consumed_at
         FROM otp_challenges
         WHERE id = $1`,
        [challengeId]
      );

      if ((res.rowCount ?? 0) === 0) {
        throw new PgRepositoryError(
          'Verification session not found. Please request a new code.',
          400,
          'OTP_NOT_FOUND'
        );
      }

      const row = res.rows[0];
      if (row.phone_e164 !== phoneE164 || row.purpose !== purpose) {
        throw new PgRepositoryError(
          'Verification session not found. Please request a new code.',
          400,
          'OTP_NOT_FOUND'
        );
      }
      if (row.consumed_at) {
        throw new PgRepositoryError(
          'This verification code has already been used. Please request a new one.',
          400,
          'OTP_CONSUMED'
        );
      }
      if (new Date(row.expires_at).getTime() <= Date.now()) {
        throw new PgRepositoryError(
          'Verification code expired. Please request a new code.',
          400,
          'OTP_EXPIRED'
        );
      }
      if (Number(row.attempts) >= OTP_MAX_ATTEMPTS) {
        throw new PgRepositoryError(
          'Maximum verification attempts exceeded. Please request a new code.',
          429,
          'OTP_LOCKED'
        );
      }

      return {
        id: row.id,
        codeHash: row.code_hash,
        salt: row.salt,
        attempts: Number(row.attempts),
      };
    }

    case 'otp.incrementAttempts': {
      const challengeId = assertNonEmptyString(payload.challengeId, 'challengeId', 80);
      const res = await pool.query<{ attempts: number }>(
        `UPDATE otp_challenges
         SET attempts = attempts + 1
         WHERE id = $1
         RETURNING attempts`,
        [challengeId]
      );
      const attempts =
        (res.rowCount ?? 0) > 0 ? Number(res.rows[0].attempts) : OTP_MAX_ATTEMPTS;
      return {
        attempts,
        remaining: Math.max(0, OTP_MAX_ATTEMPTS - attempts),
      };
    }

    case 'reservations.complete': {
      const challengeId = assertNonEmptyString(payload.challengeId, 'challengeId', 80);
      const fullName = assertNonEmptyString(payload.fullName, 'fullName', 100);
      const dialCode = assertNonEmptyString(payload.dialCode, 'dialCode', 10);
      const countryName = assertNonEmptyString(payload.countryName, 'countryName', 80);
      const phoneE164 = assertE164(payload.phoneE164);
      const email = assertOptionalEmail(payload.email);

      return withPgTransaction(pool, async (client) => {
        await consumeChallengeAtomic(client, challengeId, phoneE164, 'reservation');

        const existingRes = await client.query<{ id: string; status: string }>(
          'SELECT id, status::text AS status FROM users WHERE phone_e164 = $1 FOR UPDATE',
          [phoneE164]
        );
        const existing = (existingRes.rowCount ?? 0) > 0 ? existingRes.rows[0] : null;

        if (existing && existing.status !== 'pending_reservation') {
          throw new PgRepositoryError(
            'This WhatsApp number is already registered with EGAI Hive.',
            409,
            'DUPLICATE_PHONE'
          );
        }

        const verifiedAt = new Date().toISOString();

        if (existing) {
          await client.query(
            `UPDATE users
             SET full_name = $1, country_code = $2, country_name = $3, email = $4,
                 status = 'verified_reservation', updated_at = $5::timestamptz
             WHERE id = $6`,
            [fullName, dialCode, countryName, email, verifiedAt, existing.id]
          );

          await client.query(
            `INSERT INTO reservations (id, user_id, full_name, country_code, country_name, phone_e164, email, status, otp_verified_at, created_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, 'verified_reservation', $8::timestamptz, $8::timestamptz)
             ON CONFLICT (user_id) DO UPDATE SET
               full_name = EXCLUDED.full_name,
               country_code = EXCLUDED.country_code,
               country_name = EXCLUDED.country_name,
               email = EXCLUDED.email,
               status = 'verified_reservation',
               otp_verified_at = EXCLUDED.otp_verified_at`,
            [
              `res_${crypto.randomUUID()}`,
              existing.id,
              fullName,
              dialCode,
              countryName,
              phoneE164,
              email,
              verifiedAt,
            ]
          );
        } else {
          const userId = `usr_${crypto.randomUUID()}`;
          const reservationId = `res_${crypto.randomUUID()}`;

          await client.query(
            `INSERT INTO users (id, full_name, country_code, country_name, phone_e164, email, status, invited_by_user_id, created_at, activated_at, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6, 'verified_reservation', NULL, $7::timestamptz, NULL, $7::timestamptz)`,
            [userId, fullName, dialCode, countryName, phoneE164, email, verifiedAt]
          );

          await client.query(
            `INSERT INTO reservations (id, user_id, full_name, country_code, country_name, phone_e164, email, status, otp_verified_at, created_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, 'verified_reservation', $8::timestamptz, $8::timestamptz)`,
            [reservationId, userId, fullName, dialCode, countryName, phoneE164, email, verifiedAt]
          );
        }

        return {
          status: 'verified_reservation' as const,
          fullName,
          phoneE164,
          verifiedAt,
        };
      });
    }

    case 'auth.completeLogin': {
      const challengeId = assertNonEmptyString(payload.challengeId, 'challengeId', 80);
      const phoneE164 = assertE164(payload.phoneE164);

      return withPgTransaction(pool, async (client) => {
        await consumeChallengeAtomic(client, challengeId, phoneE164, 'login');

        const userRes = await client.query(
          `SELECT id, full_name, country_code, country_name, phone_e164, email,
                  status::text AS status, invited_by_user_id, created_at, activated_at, updated_at
           FROM users
           WHERE phone_e164 = $1`,
          [phoneE164]
        );
        if ((userRes.rowCount ?? 0) === 0) {
          throw new PgRepositoryError(
            'No reservation or account found for this WhatsApp number.',
            404,
            'ACCOUNT_NOT_FOUND'
          );
        }

        const user = mapUserRow(userRes.rows[0]);
        if (user.status === 'activated') {
          await ensureUserProvisioned(client, user.id);
        }
        return { user };
      });
    }

    case 'auth.requireActiveUser': {
      const userId = assertNonEmptyString(payload.userId, 'userId', 80);
      const res = await pool.query(
        `SELECT id, full_name, country_code, country_name, phone_e164, email,
                status::text AS status, invited_by_user_id, created_at, activated_at, updated_at
         FROM users
         WHERE id = $1`,
        [userId]
      );
      if ((res.rowCount ?? 0) === 0) {
        throw new PgRepositoryError('Account not found.', 401, 'UNAUTHORIZED');
      }
      const user = mapUserRow(res.rows[0]);
      if (user.status !== 'activated') {
        throw new PgRepositoryError(
          user.status === 'suspended'
            ? 'Your account has been suspended. Please contact support@egaihive.com.'
            : 'Your account is not activated.',
          403,
          'FORBIDDEN'
        );
      }
      return { user };
    }

    case 'account.getSettings': {
      const userId = assertNonEmptyString(payload.userId, 'userId', 80);
      const res = await pool.query(
        `SELECT u.id,u.full_name,u.email,s.username,COALESCE(s.preferences,'{}'::jsonb) AS preferences
         FROM users u LEFT JOIN user_settings s ON s.user_id=u.id WHERE u.id=$1`,
        [userId]
      );
      if ((res.rowCount ?? 0) === 0) throw new PgRepositoryError('Account not found.', 404, 'ACCOUNT_NOT_FOUND');
      const row = res.rows[0];
      return { profile: { id: row.id, fullName: row.full_name, email: row.email, username: row.username || '' }, preferences: row.preferences || {} };
    }
    case 'account.updateSettings': {
      const userId = assertNonEmptyString(payload.userId, 'userId', 80);
      const name = payload.fullName === undefined ? undefined : assertNonEmptyString(payload.fullName, 'fullName', 80);
      const username = payload.username === undefined ? undefined : String(payload.username).trim();
      if (username !== undefined && username !== '' && !/^[A-Za-z0-9_]{3,30}$/.test(username)) throw new PgRepositoryError('Username must be 3–30 letters, numbers or underscores.', 400, 'INVALID_USERNAME');
      const source = payload.preferences && typeof payload.preferences === 'object' && !Array.isArray(payload.preferences) ? payload.preferences as Record<string, unknown> : {};
      const clean: Record<string, string> = {};
      for (const key of ['nickname','occupation','about','know','response','theme','language']) {
        const value = source[key];
        if (value !== undefined) {
          if (typeof value !== 'string' || value.length > 5000) throw new PgRepositoryError('Invalid preference value.', 400, 'INVALID_PREFERENCES');
          clean[key] = value;
        }
      }
      try {
        return await withPgTransaction(pool, async (client) => {
          if (name !== undefined) await client.query('UPDATE users SET full_name=$2,updated_at=NOW() WHERE id=$1', [userId, name]);
          await client.query(
            `INSERT INTO user_settings(user_id,username,preferences,updated_at)
             VALUES($1,$2,$3::jsonb,NOW())
             ON CONFLICT(user_id) DO UPDATE SET
               username=CASE WHEN $2::text IS NULL THEN user_settings.username ELSE EXCLUDED.username END,
               preferences=user_settings.preferences || EXCLUDED.preferences,
               updated_at=NOW()`,
            [userId, username === undefined ? null : (username || null), JSON.stringify(clean)]
          );
          const result = await client.query(
            `SELECT u.id,u.full_name,u.email,s.username,COALESCE(s.preferences,'{}'::jsonb) AS preferences
             FROM users u LEFT JOIN user_settings s ON s.user_id=u.id WHERE u.id=$1`,
            [userId]
          );
          const row = result.rows[0];
          return { profile: { id: row.id, fullName: row.full_name, email: row.email, username: row.username || '' }, preferences: row.preferences || {} };
        });
      } catch (error) {
        if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') throw new PgRepositoryError('This username is already in use.', 409, 'USERNAME_IN_USE');
        throw error;
      }
    }
    case 'account.delete': {
      const userId = assertNonEmptyString(payload.userId, 'userId', 80);
      const password = typeof payload.password === 'string' ? payload.password : '';
      const res = await pool.query('SELECT password_hash FROM user_credentials WHERE user_id=$1', [userId]);
      if ((res.rowCount ?? 0) === 0 || !verifyPassword(password, String(res.rows[0].password_hash))) throw new PgRepositoryError('Password confirmation failed.', 401, 'INVALID_CREDENTIALS');
      const deleted = await pool.query('DELETE FROM users WHERE id=$1', [userId]);
      if ((deleted.rowCount ?? 0) === 0) throw new PgRepositoryError('Account not found.', 404, 'ACCOUNT_NOT_FOUND');
      return { deleted: true };
    }
    case 'account.changePassword': {
      const userId = assertNonEmptyString(payload.userId, 'userId', 80);
      const currentPassword = typeof payload.currentPassword === 'string' ? payload.currentPassword : '';
      const newPassword = typeof payload.newPassword === 'string' ? payload.newPassword : '';
      if (newPassword.length < 8 || newPassword.length > 128) throw new PgRepositoryError('New password must be 8–128 characters.', 400, 'INVALID_PASSWORD');
      const res = await pool.query('SELECT password_hash FROM user_credentials WHERE user_id=$1', [userId]);
      if ((res.rowCount ?? 0) === 0 || !verifyPassword(currentPassword, String(res.rows[0].password_hash))) throw new PgRepositoryError('Current password is incorrect.', 401, 'INVALID_CREDENTIALS');
      await pool.query('UPDATE user_credentials SET password_hash=$2,updated_at=NOW() WHERE user_id=$1', [userId, hashPassword(newPassword)]);
      return { changed: true };
    }
    case 'conversations.list': {
      const userId = assertNonEmptyString(payload.userId, 'userId', 80);
      const res = await pool.query(
        `SELECT id,title,messages,created_at,updated_at FROM user_conversations
         WHERE user_id=$1 ORDER BY updated_at DESC LIMIT 500`,
        [userId]
      );
      return { conversations: res.rows.map(row => ({ id: row.id, title: row.title, messages: row.messages || [], createdAt: toIso(row.created_at), updatedAt: toIso(row.updated_at) })) };
    }
    case 'conversations.save': {
      const userId = assertNonEmptyString(payload.userId, 'userId', 80);
      const id = assertNonEmptyString(payload.id, 'id', 80);
      const title = assertNonEmptyString(payload.title || 'New chat', 'title', 120);
      const messages = Array.isArray(payload.messages) ? payload.messages : [];
      if (messages.length > 200) throw new PgRepositoryError('A conversation cannot contain more than 200 messages.', 400, 'MESSAGE_LIMIT');
      for (const message of messages) {
        if (!message || !['user','assistant'].includes(message.role) || typeof message.content !== 'string' || message.content.length > 20000) throw new PgRepositoryError('Invalid conversation message.', 400, 'INVALID_MESSAGE');
      }
      const res = await pool.query(
        `INSERT INTO user_conversations(id,user_id,title,messages,updated_at)
         VALUES($1,$2,$3,$4::jsonb,NOW())
         ON CONFLICT(id) DO UPDATE SET title=EXCLUDED.title,messages=EXCLUDED.messages,updated_at=NOW()
         WHERE user_conversations.user_id=EXCLUDED.user_id
         RETURNING id,title,messages,created_at,updated_at`,
        [id,userId,title,JSON.stringify(messages)]
      );
      if ((res.rowCount ?? 0) === 0) throw new PgRepositoryError('Conversation not found.', 404, 'CONVERSATION_NOT_FOUND');
      const row = res.rows[0];
      return { conversation: { id: row.id, title: row.title, messages: row.messages || [], createdAt: toIso(row.created_at), updatedAt: toIso(row.updated_at) } };
    }
    case 'conversations.clear': {
      const userId = assertNonEmptyString(payload.userId, 'userId', 80);
      await pool.query('DELETE FROM user_conversations WHERE user_id=$1', [userId]);
      return { cleared: true };
    }
    case 'conversations.delete': {
      const userId = assertNonEmptyString(payload.userId, 'userId', 80);
      const id = assertNonEmptyString(payload.id, 'id', 80);
      await pool.query('DELETE FROM user_conversations WHERE id=$1 AND user_id=$2', [id,userId]);
      return { deleted: true };
    }
    case 'invitations.getPublic': {
      const code = assertNonEmptyString(payload.code, 'code', 40).toUpperCase();
      const res = await pool.query<{
        id: string;
        code: string;
        max_uses: number;
        used_count: number;
        status: string;
        owner_name: string;
      }>(
        `SELECT i.id, i.code, i.max_uses, i.used_count, i.status::text AS status, u.full_name AS owner_name
         FROM invitations i
         JOIN users u ON u.id = i.owner_user_id
         WHERE i.code = $1`,
        [code]
      );
      if ((res.rowCount ?? 0) === 0) {
        return { invitation: null };
      }
      const row = res.rows[0];
      return {
        invitation: {
          code: row.code,
          ownerName: row.owner_name,
          ...evaluateInvitationState(Number(row.used_count), Number(row.max_uses)),
        },
      };
    }

    case 'invitations.redeem': {
      const inviteCode = assertNonEmptyString(payload.inviteCode, 'inviteCode', 40).toUpperCase();
      const challengeId = assertNonEmptyString(payload.challengeId, 'challengeId', 80);
      const fullName = assertNonEmptyString(payload.fullName, 'fullName', 100);
      const dialCode = assertNonEmptyString(payload.dialCode, 'dialCode', 10);
      const countryName = assertNonEmptyString(payload.countryName, 'countryName', 80);
      const phoneE164 = assertE164(payload.phoneE164);

      return withPgTransaction(pool, async (client) => {
        await consumeChallengeAtomic(client, challengeId, phoneE164, 'invite');

        const dupCheck = await client.query(
          'SELECT id FROM users WHERE phone_e164 = $1',
          [phoneE164]
        );
        if ((dupCheck.rowCount ?? 0) > 0) {
          throw new PgRepositoryError(
            'This WhatsApp number is already registered with EGAI Hive.',
            409,
            'DUPLICATE_PHONE'
          );
        }

        const updateRes = await client.query<{
          id: string;
          owner_user_id: string;
          max_uses: number;
          used_count: number;
          status: string;
        }>(
          `UPDATE invitations
           SET used_count = used_count + 1,
               status = CASE WHEN used_count + 1 >= max_uses THEN 'exhausted'::invitation_status ELSE 'active'::invitation_status END
           WHERE code = $1 AND used_count < max_uses AND status = 'active'
           RETURNING id, owner_user_id, max_uses, used_count, status::text AS status`,
          [inviteCode]
        );

        if ((updateRes.rowCount ?? 0) !== 1) {
          const exists = await client.query(
            'SELECT id FROM invitations WHERE code = $1',
            [inviteCode]
          );
          if ((exists.rowCount ?? 0) === 0) {
            throw new PgRepositoryError(
              'Invitation link is invalid or does not exist.',
              404,
              'INVITE_NOT_FOUND'
            );
          }
          throw new PgRepositoryError(
            'This invitation link has already reached its maximum of 3 redemptions.',
            409,
            'INVITE_EXHAUSTED'
          );
        }

        const inv = updateRes.rows[0];
        const newUserId = `usr_${crypto.randomUUID()}`;
        const redemptionId = `red_${crypto.randomUUID()}`;
        const nowIso = new Date().toISOString();

        const userInsert = await client.query(
          `INSERT INTO users (id, full_name, country_code, country_name, phone_e164, email, status, invited_by_user_id, created_at, activated_at, updated_at)
           VALUES ($1, $2, $3, $4, $5, NULL, 'activated', $6, $7::timestamptz, $7::timestamptz, $7::timestamptz)
           RETURNING id, full_name, country_code, country_name, phone_e164, email, status::text AS status, invited_by_user_id, created_at, activated_at, updated_at`,
          [newUserId, fullName, dialCode, countryName, phoneE164, inv.owner_user_id, nowIso]
        );

        await client.query(
          `INSERT INTO invitation_redemptions (id, invitation_id, invited_user_id, redeemed_at)
           VALUES ($1, $2, $3, $4::timestamptz)`,
          [redemptionId, inv.id, newUserId, nowIso]
        );

        await ensureUserProvisioned(client, newUserId);

        return {
          user: mapUserRow(userInsert.rows[0]),
        };
      });
    }

    case 'portal.getState': {
      const userId = assertNonEmptyString(payload.userId, 'userId', 80);

      return withPgTransaction(pool, async (client) => {
        const userRes = await client.query(
          `SELECT id, full_name, country_code, country_name, phone_e164, email,
                  status::text AS status, invited_by_user_id, created_at, activated_at, updated_at
           FROM users
           WHERE id = $1`,
          [userId]
        );
        if ((userRes.rowCount ?? 0) === 0) {
          throw new PgRepositoryError('User not found.', 404, 'NOT_FOUND');
        }
        const user = mapUserRow(userRes.rows[0]);
        if (user.status !== 'activated') {
          throw new PgRepositoryError('Account is not activated.', 403, 'FORBIDDEN');
        }

        await ensureUserProvisioned(client, userId);

        const prefRes = await client.query<{
          provider: IntegrationProvider;
          selected: boolean;
          updated_at: string | Date;
        }>(
          `SELECT provider::text AS provider, selected, updated_at
           FROM integration_preferences
           WHERE user_id = $1`,
          [userId]
        );

        const oauthRes = await client.query<{
          provider: IntegrationProvider;
          status: 'not_connected' | 'pending' | 'connected' | 'revoked';
        }>(
          `SELECT provider::text AS provider, status::text AS status
           FROM oauth_connections
           WHERE user_id = $1`,
          [userId]
        );

        const prefMap = new Map(prefRes.rows.map((r) => [r.provider, r]));
        const oauthMap = new Map(oauthRes.rows.map((r) => [r.provider, r.status]));

        const integrations = INTEGRATION_PROVIDERS.map((provider) => {
          const pref = prefMap.get(provider);
          return {
            provider,
            selected: Boolean(pref?.selected),
            oauthStatus: oauthMap.get(provider) ?? ('not_connected' as const),
            updatedAt: toNullableIso(pref?.updated_at),
          };
        });

        const invRes = await client.query<{
          id: string;
          code: string;
          max_uses: number;
          used_count: number;
          status: string;
        }>(
          `SELECT id, code, max_uses, used_count, status::text AS status
           FROM invitations
           WHERE owner_user_id = $1`,
          [userId]
        );
        const inv = invRes.rows[0];

        const redemptionsRes = await client.query<{
          id: string;
          invited_name: string;
          redeemed_at: string | Date;
        }>(
          `SELECT r.id, u.full_name AS invited_name, r.redeemed_at
           FROM invitation_redemptions r
           JOIN users u ON u.id = r.invited_user_id
           WHERE r.invitation_id = $1
           ORDER BY r.redeemed_at ASC`,
          [inv.id]
        );

        return {
          user,
          integrations,
          invitation: {
            code: inv.code,
            ...evaluateInvitationState(Number(inv.used_count), Number(inv.max_uses)),
            redemptions: redemptionsRes.rows.map((r) => ({
              id: String(r.id),
              invitedName: String(r.invited_name),
              redeemedAt: toIso(r.redeemed_at),
            })),
          },
        };
      });
    }

    case 'portal.setIntegrationPreference': {
      const userId = assertNonEmptyString(payload.userId, 'userId', 80);
      const provider = assertProvider(payload.provider);
      const selected = Boolean(payload.selected);

      await withPgTransaction(pool, async (client) => {
        const userRes = await client.query<{ status: string }>(
          'SELECT status::text AS status FROM users WHERE id = $1',
          [userId]
        );
        if ((userRes.rowCount ?? 0) === 0 || userRes.rows[0].status !== 'activated') {
          throw new PgRepositoryError('Account is not activated.', 403, 'FORBIDDEN');
        }

        await client.query(
          `INSERT INTO integration_preferences (id, user_id, provider, selected, updated_at)
           VALUES ($1, $2, $3::integration_provider, $4, NOW())
           ON CONFLICT (user_id, provider) DO UPDATE SET
             selected = EXCLUDED.selected,
             updated_at = EXCLUDED.updated_at`,
          [`pref_${userId}_${provider}`, userId, provider, selected]
        );
      });

      return executePgOperation(pool, 'portal.getState', { userId }, env);
    }

    case 'admin.authStatus': {
      const envPass = env.ADMIN_PASSCODE?.trim();
      if (envPass) {
        return { mode: 'env_passcode' };
      }
      const res = await pool.query<{ total: number }>(
        'SELECT COUNT(*)::int AS total FROM admin_users'
      );
      const total = Number(res.rows[0]?.total ?? 0);
      return { mode: total > 0 ? 'claimed_admin' : 'setup_required' };
    }

    case 'admin.setupFirst': {
      const envPass = env.ADMIN_PASSCODE?.trim();
      if (envPass) {
        throw new PgRepositoryError(
          'Admin passcode is configured by server environment. Use standard admin login.',
          409,
          'ADMIN_ENV_CONFIGURED'
        );
      }

      const email = assertOptionalEmail(payload.email);
      if (!email) {
        throw new PgRepositoryError('Please enter a valid admin email address.', 400, 'VALIDATION_ERROR');
      }
      const name = assertNonEmptyString(payload.name, 'name', 80);
      if (name.length < 2) {
        throw new PgRepositoryError('Name must be between 2 and 80 characters.', 400, 'VALIDATION_ERROR');
      }
      const password = typeof payload.password === 'string' ? payload.password : '';
      if (password.length < 8 || password.length > 128) {
        throw new PgRepositoryError('Password must be at least 8 characters.', 400, 'VALIDATION_ERROR');
      }

      const adminId = `adm_${crypto.randomUUID()}`;
      const passwordHash = hashPassword(password);

      await withPgTransaction(pool, async (client) => {
        const countRes = await client.query<{ total: number }>(
          'SELECT COUNT(*)::int AS total FROM admin_users'
        );
        if (Number(countRes.rows[0]?.total ?? 0) > 0) {
          throw new PgRepositoryError(
            'An admin account has already been claimed. Please sign in.',
            409,
            'ADMIN_ALREADY_CLAIMED'
          );
        }

        await client.query(
          `INSERT INTO admin_users (id, email, name, password_hash, role, created_at)
           VALUES ($1, $2, $3, $4, 'admin', NOW())`,
          [adminId, email, name, passwordHash]
        );
      });

      return { admin: { id: adminId, email, name } };
    }

    case 'admin.login': {
      const password = typeof payload.password === 'string' ? payload.password : '';
      const envPass = env.ADMIN_PASSCODE?.trim();

      if (envPass) {
        if (!constantTimeEqualString(password, envPass)) {
          throw new PgRepositoryError('Invalid admin credentials.', 401, 'INVALID_CREDENTIALS');
        }
        return {
          admin: {
            id: 'adm_env',
            email: 'admin@egaihive.com',
            name: 'Portal Administrator',
          },
        };
      }

      const countRes = await pool.query<{ total: number }>(
        'SELECT COUNT(*)::int AS total FROM admin_users'
      );
      if (Number(countRes.rows[0]?.total ?? 0) === 0) {
        throw new PgRepositoryError(
          'Admin setup required before signing in.',
          400,
          'SETUP_REQUIRED'
        );
      }

      const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
      if (!email) {
        throw new PgRepositoryError('Invalid admin email or password.', 401, 'INVALID_CREDENTIALS');
      }

      const rowRes = await pool.query<{
        id: string;
        email: string;
        name: string;
        password_hash: string;
      }>('SELECT id, email, name, password_hash FROM admin_users WHERE email = $1', [email]);

      const row = (rowRes.rowCount ?? 0) > 0 ? rowRes.rows[0] : null;
      if (!row || !verifyPassword(password, row.password_hash)) {
        throw new PgRepositoryError('Invalid admin email or password.', 401, 'INVALID_CREDENTIALS');
      }

      return {
        admin: {
          id: String(row.id),
          email: String(row.email),
          name: String(row.name),
        },
      };
    }

    case 'admin.overview': {
      const search =
        typeof payload.search === 'string' ? payload.search.trim().toLowerCase() : '';
      const statusFilter =
        typeof payload.status === 'string' ? payload.status.trim() : 'all';

      const usersRes = await pool.query(
        `SELECT u.id, u.full_name, u.country_code, u.country_name, u.phone_e164, u.email,
                u.status::text AS status, u.invited_by_user_id, u.created_at, u.activated_at, u.updated_at,
                inv.full_name AS invited_by_name
         FROM users u
         LEFT JOIN users inv ON inv.id = u.invited_by_user_id
         ORDER BY u.created_at DESC`
      );

      const selectedPrefsRes = await pool.query<{
        user_id: string;
        provider: string;
      }>(
        `SELECT user_id, provider::text AS provider
         FROM integration_preferences
         WHERE selected = TRUE`
      );

      const prefsByUser = new Map<string, string[]>();
      for (const row of selectedPrefsRes.rows) {
        const list = prefsByUser.get(row.user_id) ?? [];
        list.push(String(row.provider));
        prefsByUser.set(row.user_id, list);
      }

      const allUsers = usersRes.rows.map((r) => ({
        ...mapUserRow(r),
        invitedByName: r.invited_by_name ? String(r.invited_by_name) : null,
        selectedIntegrations: prefsByUser.get(String(r.id)) ?? [],
      }));

      const users = allUsers.filter((u) => {
        if (statusFilter && statusFilter !== 'all' && u.status !== statusFilter) {
          return false;
        }
        if (search) {
          return (
            u.fullName.toLowerCase().includes(search) ||
            u.phoneE164.toLowerCase().includes(search) ||
            Boolean(u.email && u.email.toLowerCase().includes(search))
          );
        }
        return true;
      });

      const invRes = await pool.query<{
        id: string;
        code: string;
        max_uses: number;
        used_count: number;
        status: string;
        created_at: string | Date;
        owner_id: string;
        owner_name: string;
        owner_phone: string;
      }>(
        `SELECT i.id, i.code, i.max_uses, i.used_count, i.status::text AS status, i.created_at,
                u.id AS owner_id, u.full_name AS owner_name, u.phone_e164 AS owner_phone
         FROM invitations i
         JOIN users u ON u.id = i.owner_user_id
         ORDER BY i.created_at DESC`
      );

      const invitations = invRes.rows.map((row) => ({
        id: String(row.id),
        code: String(row.code),
        ownerId: String(row.owner_id),
        ownerName: String(row.owner_name),
        ownerPhone: String(row.owner_phone),
        createdAt: toIso(row.created_at),
        ...evaluateInvitationState(Number(row.used_count), Number(row.max_uses)),
      }));

      const counts = {
        total: allUsers.length,
        pending_reservation: allUsers.filter((r) => r.status === 'pending_reservation').length,
        verified_reservation: allUsers.filter((r) => r.status === 'verified_reservation').length,
        activated: allUsers.filter((r) => r.status === 'activated').length,
        suspended: allUsers.filter((r) => r.status === 'suspended').length,
      };

      return { users, invitations, counts };
    }

    case 'admin.updateUserStatus': {
      const userId = assertNonEmptyString(payload.userId, 'userId', 80);
      const nextStatus = assertNonEmptyString(payload.status, 'status', 20);
      if (nextStatus !== 'activated' && nextStatus !== 'suspended') {
        throw new PgRepositoryError('Status must be activated or suspended.', 400, 'INVALID_STATUS');
      }

      return withPgTransaction(pool, async (client) => {
        const existingRes = await client.query(
          'SELECT id FROM users WHERE id = $1 FOR UPDATE',
          [userId]
        );
        if ((existingRes.rowCount ?? 0) === 0) {
          throw new PgRepositoryError('User not found.', 404, 'USER_NOT_FOUND');
        }

        if (nextStatus === 'activated') {
          await client.query(
            `UPDATE users
             SET status = 'activated', activated_at = COALESCE(activated_at, NOW()), updated_at = NOW()
             WHERE id = $1`,
            [userId]
          );
        } else {
          await client.query(
            `UPDATE users
             SET status = 'suspended', updated_at = NOW()
             WHERE id = $1`,
            [userId]
          );
        }

        await client.query(
          `UPDATE reservations SET status = $1::account_status WHERE user_id = $2`,
          [nextStatus, userId]
        );

        if (nextStatus === 'activated') {
          await ensureUserProvisioned(client, userId);
        }

        const updatedRes = await client.query(
          `SELECT id, full_name, country_code, country_name, phone_e164, email,
                  status::text AS status, invited_by_user_id, created_at, activated_at, updated_at
           FROM users
           WHERE id = $1`,
          [userId]
        );
        return { user: mapUserRow(updatedRes.rows[0]) };
      });
    }

    case 'admin.integrations.list': {
      const result = await pool.query<{
        provider: string; display_name: string; description: string;
        category: string; enabled: boolean; scopes: string[] | null;
        updated_at: string | Date;
      }>(
        `SELECT provider, display_name, description, category, enabled, scopes, updated_at
         FROM integration_catalog ORDER BY category, display_name`
      );
      return {
        integrations: result.rows.map((row) => ({
          provider: String(row.provider),
          displayName: String(row.display_name),
          description: String(row.description),
          category: String(row.category),
          enabled: Boolean(row.enabled),
          scopes: Array.isArray(row.scopes) ? row.scopes : [],
          updatedAt: toIso(row.updated_at),
        })),
      };
    }

    case 'admin.integrations.update': {
      const provider = assertProvider(payload.provider);
      if (typeof payload.enabled !== 'boolean') {
        throw new PgRepositoryError('enabled must be a boolean.', 400, 'VALIDATION_ERROR');
      }
      const result = await pool.query<{
        provider: string; display_name: string; description: string;
        category: string; enabled: boolean; scopes: string[] | null;
        updated_at: string | Date;
      }>(
        `UPDATE integration_catalog
         SET enabled = $2, updated_at = NOW()
         WHERE provider = $1
         RETURNING provider, display_name, description, category, enabled, scopes, updated_at`,
        [provider, payload.enabled]
      );
      if ((result.rowCount ?? 0) === 0) {
        throw new PgRepositoryError('Integration provider not found.', 404, 'INTEGRATION_NOT_FOUND');
      }
      const row = result.rows[0];
      return {
        integration: {
          provider: String(row.provider),
          displayName: String(row.display_name),
          description: String(row.description),
          category: String(row.category),
          enabled: Boolean(row.enabled),
          scopes: Array.isArray(row.scopes) ? row.scopes : [],
          updatedAt: toIso(row.updated_at),
        },
      };
    }

    default:
      throw new PgRepositoryError('Operation is not permitted.', 403, 'FORBIDDEN_OPERATION');
  }
}
