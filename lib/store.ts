import crypto from 'node:crypto';
import { getDatabase, getSessionSecret } from './db';
import {
  AccountStatus,
  INTEGRATION_PROVIDERS,
  IntegrationProvider,
  OTP_EXPIRY_MS,
  OTP_MAX_ATTEMPTS,
  checkRateLimitState,
  constantTimeEqualString,
  evaluateInvitationState,
  evaluateLoginAccountStatus,
  generateInviteCode,
  generateOtpCode,
  hashOtpCode,
  hashPassword,
  normalizePhoneNumber,
  signSessionToken,
  validateReservationInput,
  verifyOtpCodeHash,
  verifyPassword,
  verifySessionToken,
} from './domain';
import { dispatchWhatsAppOtp } from './whatsapp';

export class StoreError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 400, code = 'BAD_REQUEST') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export interface UserRecord {
  id: string;
  fullName: string;
  countryCode: string;
  countryName: string;
  phoneE164: string;
  email: string | null;
  status: AccountStatus;
  invitedByUserId: string | null;
  createdAt: string;
  activatedAt: string | null;
  updatedAt: string;
}

export interface IntegrationCardState {
  provider: IntegrationProvider;
  selected: boolean;
  oauthStatus: 'not_connected' | 'pending' | 'connected' | 'revoked';
  updatedAt: string | null;
}

export interface PortalState {
  user: UserRecord;
  integrations: IntegrationCardState[];
  invitation: {
    code: string;
    usedCount: number;
    maxUses: number;
    remaining: number;
    isExhausted: boolean;
    status: 'active' | 'exhausted';
    redemptions: Array<{
      id: string;
      invitedName: string;
      redeemedAt: string;
    }>;
  };
}

function mapUserRow(row: Record<string, unknown>): UserRecord {
  return {
    id: String(row.id),
    fullName: String(row.full_name),
    countryCode: String(row.country_code),
    countryName: String(row.country_name),
    phoneE164: String(row.phone_e164),
    email: row.email ? String(row.email) : null,
    status: String(row.status) as AccountStatus,
    invitedByUserId: row.invited_by_user_id ? String(row.invited_by_user_id) : null,
    createdAt: String(row.created_at),
    activatedAt: row.activated_at ? String(row.activated_at) : null,
    updatedAt: String(row.updated_at),
  };
}

function ensureUserHasInvitationAndPreferences(
  userId: string,
  nowIso: string,
  dbPath?: string
): void {
  const db = getDatabase(dbPath);
  const existingInv = db
    .prepare('SELECT id FROM invitations WHERE owner_user_id = ?')
    .get(userId);
  if (!existingInv) {
    let code = generateInviteCode();
    for (let attempt = 0; attempt < 5; attempt++) {
      const collision = db
        .prepare('SELECT id FROM invitations WHERE code = ?')
        .get(code);
      if (!collision) break;
      code = generateInviteCode();
    }
    db.prepare(
      `INSERT INTO invitations (id, owner_user_id, code, max_uses, used_count, status, created_at)
       VALUES (?, ?, ?, 3, 0, 'active', ?)`
    ).run(`inv_${crypto.randomUUID()}`, userId, code, nowIso);
  }

  for (const provider of INTEGRATION_PROVIDERS) {
    db.prepare(
      `INSERT OR IGNORE INTO integration_preferences (id, user_id, provider, selected, updated_at)
       VALUES (?, ?, ?, 0, ?)`
    ).run(`pref_${userId}_${provider}`, userId, provider, nowIso);

    db.prepare(
      `INSERT OR IGNORE INTO oauth_connections (id, user_id, provider, status, scopes, connected_at, updated_at)
       VALUES (?, ?, ?, 'not_connected', NULL, NULL, ?)`
    ).run(`oauth_${userId}_${provider}`, userId, provider, nowIso);
  }
}

export async function requestOtpChallenge(
  params: {
    purpose: 'reservation' | 'login' | 'invite';
    countryIso: string;
    phoneNumber: string;
    fullName?: string;
    email?: string;
    inviteCode?: string;
  },
  dbPath?: string
) {
  const db = getDatabase(dbPath);
  const phone = normalizePhoneNumber(params.countryIso, params.phoneNumber);
  if (!phone.valid) {
    throw new StoreError(phone.error || 'Invalid phone number.', 400, 'INVALID_PHONE');
  }

  if (params.purpose === 'reservation') {
    const validated = validateReservationInput({
      fullName: params.fullName ?? '',
      countryIso: params.countryIso,
      phoneNumber: params.phoneNumber,
      email: params.email,
    });
    if (!validated.valid) {
      const firstErr = Object.values(validated.errors)[0] || 'Invalid reservation details.';
      throw new StoreError(firstErr, 400, 'VALIDATION_ERROR');
    }

    const existingUser = db
      .prepare('SELECT id, status FROM users WHERE phone_e164 = ?')
      .get(phone.e164) as { id: string; status: AccountStatus } | undefined;

    if (existingUser && existingUser.status !== 'pending_reservation') {
      throw new StoreError(
        'This WhatsApp number is already registered with EGAI Hive.',
        409,
        'DUPLICATE_PHONE'
      );
    }
  }

  if (params.purpose === 'invite') {
    const validated = validateReservationInput({
      fullName: params.fullName ?? '',
      countryIso: params.countryIso,
      phoneNumber: params.phoneNumber,
    });
    if (!validated.valid) {
      const firstErr = Object.values(validated.errors)[0] || 'Invalid registration details.';
      throw new StoreError(firstErr, 400, 'VALIDATION_ERROR');
    }

    const code = (params.inviteCode ?? '').trim().toUpperCase();
    const inv = db
      .prepare('SELECT id, max_uses, used_count, status FROM invitations WHERE code = ?')
      .get(code) as
      | { id: string; max_uses: number; used_count: number; status: string }
      | undefined;

    if (!inv) {
      throw new StoreError('Invitation link is invalid or does not exist.', 404, 'INVITE_NOT_FOUND');
    }
    if (inv.status !== 'active' || Number(inv.used_count) >= Number(inv.max_uses)) {
      throw new StoreError(
        'This invitation link has already been used 3 times and is no longer active.',
        409,
        'INVITE_EXHAUSTED'
      );
    }

    const existingUser = db
      .prepare('SELECT id FROM users WHERE phone_e164 = ?')
      .get(phone.e164);
    if (existingUser) {
      throw new StoreError(
        'This WhatsApp number is already registered with EGAI Hive.',
        409,
        'DUPLICATE_PHONE'
      );
    }
  }

  if (params.purpose === 'login') {
    const existingUser = db
      .prepare('SELECT id FROM users WHERE phone_e164 = ?')
      .get(phone.e164);
    if (!existingUser) {
      throw new StoreError(
        'No reservation or account found for this WhatsApp number.',
        404,
        'ACCOUNT_NOT_FOUND'
      );
    }
  }

  const nowMs = Date.now();
  const rateRow = db
    .prepare('SELECT window_start_ms, last_sent_ms, request_count FROM otp_rate_limits WHERE phone_e164 = ?')
    .get(phone.e164) as
    | { window_start_ms: number; last_sent_ms: number; request_count: number }
    | undefined;

  const rateCheck = checkRateLimitState({
    lastSentAtMs: rateRow ? Number(rateRow.last_sent_ms) : null,
    windowStartMs: rateRow ? Number(rateRow.window_start_ms) : null,
    requestCount: rateRow ? Number(rateRow.request_count) : 0,
    nowMs,
  });

  if (!rateCheck.allowed) {
    throw new StoreError(
      `Too many verification requests. Please wait ${rateCheck.retryAfterSec} seconds before requesting another code.`,
      429,
      'RATE_LIMITED'
    );
  }

  const otpCode = generateOtpCode();
  const salt = crypto.randomBytes(16).toString('hex');
  const codeHash = hashOtpCode(otpCode, salt, getSessionSecret());
  const challengeId = `otp_${crypto.randomUUID()}`;
  const expiresAt = nowMs + OTP_EXPIRY_MS;
  const nowIso = new Date(nowMs).toISOString();

  db.exec('BEGIN IMMEDIATE;');
  try {
    // Invalidate previous unconsumed challenges for same phone + purpose
    db.prepare(
      `UPDATE otp_challenges SET consumed_at = ? WHERE phone_e164 = ? AND purpose = ? AND consumed_at IS NULL`
    ).run(nowIso, phone.e164, params.purpose);

    db.prepare(
      `INSERT INTO otp_challenges (id, phone_e164, purpose, code_hash, salt, attempts, expires_at, consumed_at, created_at)
       VALUES (?, ?, ?, ?, ?, 0, ?, NULL, ?)`
    ).run(challengeId, phone.e164, params.purpose, codeHash, salt, expiresAt, nowIso);

    const newWindowStart = rateCheck.resetWindow || !rateRow ? nowMs : Number(rateRow.window_start_ms);
    const newCount = rateCheck.resetWindow || !rateRow ? 1 : Number(rateRow.request_count) + 1;

    db.prepare(
      `INSERT INTO otp_rate_limits (phone_e164, window_start_ms, last_sent_ms, request_count)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(phone_e164) DO UPDATE SET
         window_start_ms = excluded.window_start_ms,
         last_sent_ms = excluded.last_sent_ms,
         request_count = excluded.request_count`
    ).run(phone.e164, newWindowStart, nowMs, newCount);

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  const dispatch = await dispatchWhatsAppOtp(phone.e164, otpCode);
  return {
    challengeId,
    phoneE164: phone.e164,
    expiresInSeconds: Math.floor(OTP_EXPIRY_MS / 1000),
    deliveryMode: dispatch.deliveryMode,
    demoOtp: dispatch.demoOtp,
    notice: dispatch.notice,
  };
}

function consumeAndVerifyOtpChallenge(
  challengeId: string,
  phoneE164: string,
  purpose: 'reservation' | 'login' | 'invite',
  otpCode: string,
  dbPath?: string
): void {
  const db = getDatabase(dbPath);
  const row = db
    .prepare(
      `SELECT id, phone_e164, purpose, code_hash, salt, attempts, expires_at, consumed_at
       FROM otp_challenges
       WHERE id = ?`
    )
    .get(challengeId) as
    | {
        id: string;
        phone_e164: string;
        purpose: string;
        code_hash: string;
        salt: string;
        attempts: number;
        expires_at: number;
        consumed_at: string | null;
      }
    | undefined;

  if (!row || row.phone_e164 !== phoneE164 || row.purpose !== purpose) {
    throw new StoreError('Verification session not found. Please request a new code.', 400, 'OTP_NOT_FOUND');
  }
  if (row.consumed_at) {
    throw new StoreError('This verification code has already been used. Please request a new one.', 400, 'OTP_CONSUMED');
  }
  if (Date.now() > Number(row.expires_at)) {
    throw new StoreError('Verification code expired. Please request a new code.', 400, 'OTP_EXPIRED');
  }
  if (Number(row.attempts) >= OTP_MAX_ATTEMPTS) {
    throw new StoreError('Maximum verification attempts exceeded. Please request a new code.', 429, 'OTP_LOCKED');
  }

  const isValid = verifyOtpCodeHash(
    otpCode.trim(),
    row.salt,
    row.code_hash,
    getSessionSecret()
  );

  if (!isValid) {
    const nextAttempts = Number(row.attempts) + 1;
    db.prepare('UPDATE otp_challenges SET attempts = ? WHERE id = ?').run(nextAttempts, row.id);
    throw new StoreError(
      `Invalid 6-digit verification code. ${Math.max(0, OTP_MAX_ATTEMPTS - nextAttempts)} attempts remaining.`,
      400,
      'OTP_INVALID'
    );
  }

  db.prepare('UPDATE otp_challenges SET consumed_at = ? WHERE id = ?').run(
    new Date().toISOString(),
    row.id
  );
}

export function completeReservationVerification(
  params: {
    challengeId: string;
    otpCode: string;
    fullName: string;
    countryIso: string;
    phoneNumber: string;
    email?: string;
  },
  dbPath?: string
) {
  const validated = validateReservationInput({
    fullName: params.fullName,
    countryIso: params.countryIso,
    phoneNumber: params.phoneNumber,
    email: params.email,
  });
  if (!validated.valid) {
    const firstErr = Object.values(validated.errors)[0] || 'Invalid reservation details.';
    throw new StoreError(firstErr, 400, 'VALIDATION_ERROR');
  }

  const db = getDatabase(dbPath);
  consumeAndVerifyOtpChallenge(
    params.challengeId,
    validated.phone.e164,
    'reservation',
    params.otpCode,
    dbPath
  );

  const nowIso = new Date().toISOString();
  const userId = `usr_${crypto.randomUUID()}`;
  const reservationId = `res_${crypto.randomUUID()}`;

  db.exec('BEGIN IMMEDIATE;');
  try {
    const existing = db
      .prepare('SELECT id, status FROM users WHERE phone_e164 = ?')
      .get(validated.phone.e164) as { id: string; status: AccountStatus } | undefined;

    if (existing && existing.status !== 'pending_reservation') {
      throw new StoreError(
        'This WhatsApp number is already registered with EGAI Hive.',
        409,
        'DUPLICATE_PHONE'
      );
    }

    if (existing) {
      db.prepare(
        `UPDATE users SET full_name = ?, country_code = ?, country_name = ?, email = ?, status = 'verified_reservation', updated_at = ? WHERE id = ?`
      ).run(
        validated.fullName,
        validated.phone.dialCode,
        validated.phone.countryName,
        validated.email,
        nowIso,
        existing.id
      );

      db.prepare(
        `INSERT INTO reservations (id, user_id, full_name, country_code, country_name, phone_e164, email, status, otp_verified_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'verified_reservation', ?, ?)
         ON CONFLICT(user_id) DO UPDATE SET
           full_name = excluded.full_name,
           country_code = excluded.country_code,
           country_name = excluded.country_name,
           email = excluded.email,
           status = 'verified_reservation',
           otp_verified_at = excluded.otp_verified_at`
      ).run(
        reservationId,
        existing.id,
        validated.fullName,
        validated.phone.dialCode,
        validated.phone.countryName,
        validated.phone.e164,
        validated.email,
        nowIso,
        nowIso
      );
    } else {
      db.prepare(
        `INSERT INTO users (id, full_name, country_code, country_name, phone_e164, email, status, invited_by_user_id, created_at, activated_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'verified_reservation', NULL, ?, NULL, ?)`
      ).run(
        userId,
        validated.fullName,
        validated.phone.dialCode,
        validated.phone.countryName,
        validated.phone.e164,
        validated.email,
        nowIso,
        nowIso
      );

      db.prepare(
        `INSERT INTO reservations (id, user_id, full_name, country_code, country_name, phone_e164, email, status, otp_verified_at, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'verified_reservation', ?, ?)`
      ).run(
        reservationId,
        userId,
        validated.fullName,
        validated.phone.dialCode,
        validated.phone.countryName,
        validated.phone.e164,
        validated.email,
        nowIso,
        nowIso
      );
    }

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  return {
    status: 'verified_reservation' as const,
    fullName: validated.fullName,
    phoneE164: validated.phone.e164,
    verifiedAt: nowIso,
  };
}

export function completeLoginVerification(
  params: {
    challengeId: string;
    otpCode: string;
    countryIso: string;
    phoneNumber: string;
  },
  dbPath?: string
) {
  const phone = normalizePhoneNumber(params.countryIso, params.phoneNumber);
  if (!phone.valid) {
    throw new StoreError(phone.error || 'Invalid phone number.', 400, 'INVALID_PHONE');
  }

  consumeAndVerifyOtpChallenge(
    params.challengeId,
    phone.e164,
    'login',
    params.otpCode,
    dbPath
  );

  const db = getDatabase(dbPath);
  const row = db.prepare('SELECT * FROM users WHERE phone_e164 = ?').get(phone.e164);
  if (!row) {
    throw new StoreError(
      'No reservation or account found for this WhatsApp number.',
      404,
      'ACCOUNT_NOT_FOUND'
    );
  }

  const user = mapUserRow(row);
  const evaluation = evaluateLoginAccountStatus(user.status);

  if (evaluation.outcome === 'allow_portal') {
    ensureUserHasInvitationAndPreferences(user.id, new Date().toISOString(), dbPath);
    const token = signSessionToken(
      { sub: user.id, role: 'user' },
      getSessionSecret()
    );
    return {
      outcome: 'activated' as const,
      token,
      user,
      message: evaluation.defaultMessage,
    };
  }

  if (evaluation.outcome === 'suspended') {
    return {
      outcome: 'suspended' as const,
      status: user.status,
      message: evaluation.defaultMessage,
    };
  }

  return {
    outcome: 'not_activated' as const,
    status: user.status,
    message: evaluation.defaultMessage,
  };
}

export function getPublicInvitationDetails(code: string, dbPath?: string) {
  const db = getDatabase(dbPath);
  const normalized = code.trim().toUpperCase();
  const row = db
    .prepare(
      `SELECT i.id, i.code, i.max_uses, i.used_count, i.status, u.full_name as owner_name
       FROM invitations i
       JOIN users u ON u.id = i.owner_user_id
       WHERE i.code = ?`
    )
    .get(normalized) as
    | {
        id: string;
        code: string;
        max_uses: number;
        used_count: number;
        status: string;
        owner_name: string;
      }
    | undefined;

  if (!row) {
    return null;
  }

  const summary = evaluateInvitationState(
    Number(row.used_count),
    Number(row.max_uses)
  );
  return {
    code: row.code,
    ownerName: row.owner_name,
    ...summary,
  };
}

export function redeemInvitationWithOtp(
  params: {
    inviteCode: string;
    challengeId: string;
    otpCode: string;
    fullName: string;
    countryIso: string;
    phoneNumber: string;
  },
  dbPath?: string
) {
  const validated = validateReservationInput({
    fullName: params.fullName,
    countryIso: params.countryIso,
    phoneNumber: params.phoneNumber,
  });
  if (!validated.valid) {
    const firstErr = Object.values(validated.errors)[0] || 'Invalid registration details.';
    throw new StoreError(firstErr, 400, 'VALIDATION_ERROR');
  }

  const normalizedCode = params.inviteCode.trim().toUpperCase();
  const db = getDatabase(dbPath);

  consumeAndVerifyOtpChallenge(
    params.challengeId,
    validated.phone.e164,
    'invite',
    params.otpCode,
    dbPath
  );

  const nowIso = new Date().toISOString();
  const newUserId = `usr_${crypto.randomUUID()}`;
  const redemptionId = `red_${crypto.randomUUID()}`;

  db.exec('BEGIN IMMEDIATE;');
  try {
    const existing = db
      .prepare('SELECT id FROM users WHERE phone_e164 = ?')
      .get(validated.phone.e164);
    if (existing) {
      throw new StoreError(
        'This WhatsApp number is already registered with EGAI Hive.',
        409,
        'DUPLICATE_PHONE'
      );
    }

    const inv = db
      .prepare('SELECT id, owner_user_id, max_uses, used_count, status FROM invitations WHERE code = ?')
      .get(normalizedCode) as
      | {
          id: string;
          owner_user_id: string;
          max_uses: number;
          used_count: number;
          status: string;
        }
      | undefined;

    if (!inv) {
      throw new StoreError('Invitation link is invalid or does not exist.', 404, 'INVITE_NOT_FOUND');
    }

    // Atomic capacity enforcement on the backend
    const updateRes = db
      .prepare(
        `UPDATE invitations
         SET used_count = used_count + 1,
             status = CASE WHEN used_count + 1 >= max_uses THEN 'exhausted' ELSE 'active' END
         WHERE id = ? AND used_count < max_uses AND status = 'active'`
      )
      .run(inv.id);

    if (Number(updateRes.changes) !== 1) {
      throw new StoreError(
        'This invitation link has already reached its maximum of 3 redemptions.',
        409,
        'INVITE_EXHAUSTED'
      );
    }

    db.prepare(
      `INSERT INTO users (id, full_name, country_code, country_name, phone_e164, email, status, invited_by_user_id, created_at, activated_at, updated_at)
       VALUES (?, ?, ?, ?, ?, NULL, 'activated', ?, ?, ?, ?)`
    ).run(
      newUserId,
      validated.fullName,
      validated.phone.dialCode,
      validated.phone.countryName,
      validated.phone.e164,
      inv.owner_user_id,
      nowIso,
      nowIso,
      nowIso
    );

    db.prepare(
      `INSERT INTO invitation_redemptions (id, invitation_id, invited_user_id, redeemed_at)
       VALUES (?, ?, ?, ?)`
    ).run(redemptionId, inv.id, newUserId, nowIso);

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  ensureUserHasInvitationAndPreferences(newUserId, nowIso, dbPath);
  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(newUserId);
  if (!userRow) {
    throw new StoreError('Failed to create user account.', 500, 'INTERNAL_ERROR');
  }

  const token = signSessionToken(
    { sub: newUserId, role: 'user' },
    getSessionSecret()
  );

  return {
    token,
    user: mapUserRow(userRow),
  };
}

export function requireUserSession(authHeader: string | null, dbPath?: string): UserRecord {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new StoreError('Authentication required.', 401, 'UNAUTHORIZED');
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifySessionToken(token, getSessionSecret());
  if (!payload || payload.role !== 'user') {
    throw new StoreError('Invalid or expired session.', 401, 'UNAUTHORIZED');
  }

  const db = getDatabase(dbPath);
  const row = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.sub);
  if (!row) {
    throw new StoreError('Account not found.', 401, 'UNAUTHORIZED');
  }
  const user = mapUserRow(row);
  if (user.status !== 'activated') {
    throw new StoreError(
      user.status === 'suspended'
        ? 'Your account has been suspended. Please contact support@egaihive.com.'
        : 'Your account is not activated.',
      403,
      'FORBIDDEN'
    );
  }
  return user;
}

export function getUserPortalState(userId: string, dbPath?: string): PortalState {
  const db = getDatabase(dbPath);
  const nowIso = new Date().toISOString();
  ensureUserHasInvitationAndPreferences(userId, nowIso, dbPath);

  const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!userRow) {
    throw new StoreError('User not found.', 404, 'NOT_FOUND');
  }
  const user = mapUserRow(userRow);

  const prefRows = db
    .prepare('SELECT provider, selected, updated_at FROM integration_preferences WHERE user_id = ?')
    .all(userId) as Array<{ provider: IntegrationProvider; selected: number; updated_at: string }>;

  const oauthRows = db
    .prepare('SELECT provider, status FROM oauth_connections WHERE user_id = ?')
    .all(userId) as Array<{
      provider: IntegrationProvider;
      status: 'not_connected' | 'pending' | 'connected' | 'revoked';
    }>;

  const prefMap = new Map(prefRows.map((r) => [r.provider, r]));
  const oauthMap = new Map(oauthRows.map((r) => [r.provider, r.status]));

  const integrations: IntegrationCardState[] = INTEGRATION_PROVIDERS.map((provider) => {
    const pref = prefMap.get(provider);
    return {
      provider,
      selected: Boolean(pref && Number(pref.selected) === 1),
      oauthStatus: oauthMap.get(provider) ?? 'not_connected',
      updatedAt: pref?.updated_at ?? null,
    };
  });

  const invRow = db
    .prepare('SELECT id, code, max_uses, used_count, status FROM invitations WHERE owner_user_id = ?')
    .get(userId) as {
      id: string;
      code: string;
      max_uses: number;
      used_count: number;
      status: string;
    };

  const redemptions = db
    .prepare(
      `SELECT r.id, u.full_name as invited_name, r.redeemed_at
       FROM invitation_redemptions r
       JOIN users u ON u.id = r.invited_user_id
       WHERE r.invitation_id = ?
       ORDER BY r.redeemed_at ASC`
    )
    .all(invRow.id) as Array<{ id: string; invited_name: string; redeemed_at: string }>;

  const summary = evaluateInvitationState(Number(invRow.used_count), Number(invRow.max_uses));

  return {
    user,
    integrations,
    invitation: {
      code: invRow.code,
      ...summary,
      redemptions: redemptions.map((r) => ({
        id: r.id,
        invitedName: r.invited_name,
        redeemedAt: r.redeemed_at,
      })),
    },
  };
}

export function setIntegrationPreference(
  userId: string,
  provider: IntegrationProvider,
  selected: boolean,
  dbPath?: string
) {
  if (!INTEGRATION_PROVIDERS.includes(provider)) {
    throw new StoreError('Unsupported integration provider.', 400, 'INVALID_PROVIDER');
  }
  const db = getDatabase(dbPath);
  const nowIso = new Date().toISOString();

  db.prepare(
    `INSERT INTO integration_preferences (id, user_id, provider, selected, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id, provider) DO UPDATE SET
       selected = excluded.selected,
       updated_at = excluded.updated_at`
  ).run(`pref_${userId}_${provider}`, userId, provider, selected ? 1 : 0, nowIso);

  return getUserPortalState(userId, dbPath);
}

// --- Admin Auth & Management ---

export function getAdminAuthStatus(dbPath?: string): {
  mode: 'env_passcode' | 'claimed_admin' | 'setup_required';
} {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    return { mode: 'env_passcode' };
  }
  const db = getDatabase(dbPath);
  const row = db.prepare('SELECT COUNT(*) as total FROM admin_users').get() as
    | { total: number }
    | undefined;
  if (row && Number(row.total) > 0) {
    return { mode: 'claimed_admin' };
  }
  return { mode: 'setup_required' };
}

export function setupFirstAdminAccount(
  params: { email: string; name: string; password: string },
  dbPath?: string
) {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    throw new StoreError(
      'Admin passcode is configured by server environment. Use standard admin login.',
      409,
      'ADMIN_ENV_CONFIGURED'
    );
  }

  const email = params.email.trim().toLowerCase();
  const name = params.name.trim();
  const password = params.password;

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    throw new StoreError('Please enter a valid admin email address.', 400, 'VALIDATION_ERROR');
  }
  if (name.length < 2 || name.length > 80) {
    throw new StoreError('Name must be between 2 and 80 characters.', 400, 'VALIDATION_ERROR');
  }
  if (password.length < 8 || password.length > 128) {
    throw new StoreError('Password must be at least 8 characters.', 400, 'VALIDATION_ERROR');
  }

  const db = getDatabase(dbPath);
  const adminId = `adm_${crypto.randomUUID()}`;
  const passwordHash = hashPassword(password);
  const nowIso = new Date().toISOString();

  db.exec('BEGIN IMMEDIATE;');
  try {
    const existing = db.prepare('SELECT COUNT(*) as total FROM admin_users').get() as {
      total: number;
    };
    if (Number(existing.total) > 0) {
      throw new StoreError(
        'An admin account has already been claimed. Please sign in.',
        409,
        'ADMIN_ALREADY_CLAIMED'
      );
    }

    db.prepare(
      `INSERT INTO admin_users (id, email, name, password_hash, role, created_at)
       VALUES (?, ?, ?, ?, 'admin', ?)`
    ).run(adminId, email, name, passwordHash, nowIso);
    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  const token = signSessionToken(
    { sub: adminId, role: 'admin' },
    getSessionSecret()
  );
  return { token, admin: { id: adminId, email, name } };
}

export function loginAdminAccount(
  params: { email?: string; password: string },
  dbPath?: string
) {
  const password = params.password || '';
  const envPass = process.env.ADMIN_PASSCODE?.trim();

  if (envPass) {
    if (!constantTimeEqualString(password, envPass)) {
      throw new StoreError('Invalid admin credentials.', 401, 'INVALID_CREDENTIALS');
    }
    const token = signSessionToken(
      { sub: 'adm_env', role: 'admin' },
      getSessionSecret()
    );
    return {
      token,
      admin: { id: 'adm_env', email: 'admin@egaihive.com', name: 'Portal Administrator' },
    };
  }

  const db = getDatabase(dbPath);
  const count = db.prepare('SELECT COUNT(*) as total FROM admin_users').get() as {
    total: number;
  };
  if (Number(count.total) === 0) {
    throw new StoreError(
      'Admin setup required before signing in.',
      400,
      'SETUP_REQUIRED'
    );
  }

  const email = (params.email ?? '').trim().toLowerCase();
  const row = email
    ? (db.prepare('SELECT * FROM admin_users WHERE email = ?').get(email) as
        | { id: string; email: string; name: string; password_hash: string }
        | undefined)
    : undefined;

  if (!row || !verifyPassword(password, row.password_hash)) {
    throw new StoreError('Invalid admin email or password.', 401, 'INVALID_CREDENTIALS');
  }

  const token = signSessionToken(
    { sub: row.id, role: 'admin' },
    getSessionSecret()
  );
  return {
    token,
    admin: { id: row.id, email: row.email, name: row.name },
  };
}

export function requireAdminSession(authHeader: string | null): { adminId: string } {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new StoreError('Admin authentication required.', 401, 'UNAUTHORIZED');
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifySessionToken(token, getSessionSecret());
  if (!payload || payload.role !== 'admin') {
    throw new StoreError('Admin privileges required.', 403, 'FORBIDDEN');
  }
  return { adminId: payload.sub };
}

export function getAdminOverview(
  filters: { search?: string; status?: string },
  dbPath?: string
) {
  const db = getDatabase(dbPath);
  const search = (filters.search ?? '').trim().toLowerCase();
  const statusFilter = (filters.status ?? '').trim();

  const allUserRows = db
    .prepare(
      `SELECT u.*, inv.full_name as invited_by_name,
              (SELECT GROUP_CONCAT(ip.provider) FROM integration_preferences ip WHERE ip.user_id = u.id AND ip.selected = 1) as selected_integrations
       FROM users u
       LEFT JOIN users inv ON inv.id = u.invited_by_user_id
       ORDER BY u.created_at DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const users = allUserRows
    .map((r) => ({
      ...mapUserRow(r),
      invitedByName: r.invited_by_name ? String(r.invited_by_name) : null,
      selectedIntegrations: r.selected_integrations
        ? String(r.selected_integrations).split(',').filter(Boolean)
        : [],
    }))
    .filter((u) => {
      if (statusFilter && statusFilter !== 'all' && u.status !== statusFilter) {
        return false;
      }
      if (search) {
        return (
          u.fullName.toLowerCase().includes(search) ||
          u.phoneE164.toLowerCase().includes(search) ||
          (u.email && u.email.toLowerCase().includes(search))
        );
      }
      return true;
    });

  const invitationRows = db
    .prepare(
      `SELECT i.id, i.code, i.max_uses, i.used_count, i.status, i.created_at,
              u.id as owner_id, u.full_name as owner_name, u.phone_e164 as owner_phone
       FROM invitations i
       JOIN users u ON u.id = i.owner_user_id
       ORDER BY i.created_at DESC`
    )
    .all() as Array<{
      id: string;
      code: string;
      max_uses: number;
      used_count: number;
      status: string;
      created_at: string;
      owner_id: string;
      owner_name: string;
      owner_phone: string;
    }>;

  const invitations = invitationRows.map((row) => {
    const summary = evaluateInvitationState(Number(row.used_count), Number(row.max_uses));
    return {
      id: row.id,
      code: row.code,
      ownerId: row.owner_id,
      ownerName: row.owner_name,
      ownerPhone: row.owner_phone,
      createdAt: row.created_at,
      ...summary,
    };
  });

  const counts = {
    total: allUserRows.length,
    pending_reservation: allUserRows.filter((r) => r.status === 'pending_reservation').length,
    verified_reservation: allUserRows.filter((r) => r.status === 'verified_reservation').length,
    activated: allUserRows.filter((r) => r.status === 'activated').length,
    suspended: allUserRows.filter((r) => r.status === 'suspended').length,
  };

  return { users, invitations, counts };
}

export function adminUpdateUserStatus(
  userId: string,
  nextStatus: 'activated' | 'suspended',
  dbPath?: string
) {
  if (nextStatus !== 'activated' && nextStatus !== 'suspended') {
    throw new StoreError('Status must be activated or suspended.', 400, 'INVALID_STATUS');
  }

  const db = getDatabase(dbPath);
  const existing = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  if (!existing) {
    throw new StoreError('User not found.', 404, 'USER_NOT_FOUND');
  }

  const nowIso = new Date().toISOString();
  db.exec('BEGIN IMMEDIATE;');
  try {
    if (nextStatus === 'activated') {
      db.prepare(
        `UPDATE users SET status = 'activated', activated_at = COALESCE(activated_at, ?), updated_at = ? WHERE id = ?`
      ).run(nowIso, nowIso, userId);
    } else {
      db.prepare(
        `UPDATE users SET status = 'suspended', updated_at = ? WHERE id = ?`
      ).run(nowIso, userId);
    }

    db.prepare(`UPDATE reservations SET status = ? WHERE user_id = ?`).run(
      nextStatus,
      userId
    );

    db.exec('COMMIT;');
  } catch (err) {
    db.exec('ROLLBACK;');
    throw err;
  }

  if (nextStatus === 'activated') {
    ensureUserHasInvitationAndPreferences(userId, nowIso, dbPath);
  }

  const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
  return mapUserRow(updated!);
}
