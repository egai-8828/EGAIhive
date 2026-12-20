import crypto from 'node:crypto';
import { getPgPool, getSessionSecret, PoolLike } from './db';
import {
  LambdaClientError,
  LambdaScope,
  invokeDatabaseLambda,
} from './lambda-client';
import { executePgOperation, PgRepositoryError } from './pg-store';
import {
  AccountStatus,
  INTEGRATION_PROVIDERS,
  IntegrationProvider,
  OTP_EXPIRY_MS,
  OTP_MAX_ATTEMPTS,
  constantTimeEqualString,
  evaluateLoginAccountStatus,
  generateOtpCode,
  hashOtpCode,
  hashPassword,
  normalizePhoneNumber,
  signSessionToken,
  validateReservationInput,
  verifyOtpCodeHash,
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

export interface StoreBackendOptions {
  pool?: PoolLike;
  lambdaInvoker?: <T = Record<string, unknown>>(
    operation: string,
    payload: Record<string, unknown>,
    scope: LambdaScope
  ) => Promise<T>;
}

async function dispatchDbOperation<T>(
  operation: string,
  payload: Record<string, unknown>,
  scope: LambdaScope = 'app',
  options?: StoreBackendOptions
): Promise<T> {
  try {
    if (options?.lambdaInvoker) {
      return await options.lambdaInvoker<T>(operation, payload, scope);
    }
    if (options?.pool) {
      return (await executePgOperation(options.pool, operation, payload, process.env)) as T;
    }
    if (process.env.DATABASE_LAMBDA_URL?.trim()) {
      return await invokeDatabaseLambda<T>(operation, payload, scope);
    }
    if (process.env.DATABASE_URL?.trim()) {
      return (await executePgOperation(getPgPool(), operation, payload, process.env)) as T;
    }
    throw new StoreError(
      'Database backend is not configured. Set DATABASE_LAMBDA_URL or DATABASE_URL.',
      503,
      'DB_NOT_CONFIGURED'
    );
  } catch (err) {
    if (err instanceof StoreError) {
      throw err;
    }
    if (err instanceof LambdaClientError || err instanceof PgRepositoryError) {
      throw new StoreError(err.message, err.status, err.code);
    }
    throw err;
  }
}

export async function checkDatabaseHealth(options?: StoreBackendOptions) {
  return dispatchDbOperation<{
    ok: boolean;
    database: 'postgresql';
    serverTime: string;
  }>('health', {}, 'app', options);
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
  options?: StoreBackendOptions
) {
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
      const firstErr =
        Object.values(validated.errors)[0] || 'Invalid reservation details.';
      throw new StoreError(firstErr, 400, 'VALIDATION_ERROR');
    }
  }

  if (params.purpose === 'invite') {
    const validated = validateReservationInput({
      fullName: params.fullName ?? '',
      countryIso: params.countryIso,
      phoneNumber: params.phoneNumber,
    });
    if (!validated.valid) {
      const firstErr =
        Object.values(validated.errors)[0] || 'Invalid registration details.';
      throw new StoreError(firstErr, 400, 'VALIDATION_ERROR');
    }
  }

  const otpCode = generateOtpCode();
  const salt = crypto.randomBytes(16).toString('hex');
  const codeHash = hashOtpCode(otpCode, salt, getSessionSecret());

  const challenge = await dispatchDbOperation<{
    challengeId: string;
    phoneE164: string;
    expiresInSeconds: number;
  }>(
    'otp.createChallenge',
    {
      purpose: params.purpose,
      phoneE164: phone.e164,
      codeHash,
      salt,
      inviteCode: params.inviteCode?.trim().toUpperCase() || undefined,
    },
    'app',
    options
  );

  const dispatch = await dispatchWhatsAppOtp(phone.e164, otpCode);
  return {
    challengeId: challenge.challengeId,
    phoneE164: challenge.phoneE164,
    expiresInSeconds: challenge.expiresInSeconds || Math.floor(OTP_EXPIRY_MS / 1000),
    deliveryMode: dispatch.deliveryMode,
    demoOtp: dispatch.demoOtp,
    notice: dispatch.notice,
  };
}

async function verifyOtpBeforeCommit(
  challengeId: string,
  phoneE164: string,
  purpose: 'reservation' | 'login' | 'invite',
  otpCode: string,
  options?: StoreBackendOptions
): Promise<void> {
  const challenge = await dispatchDbOperation<{
    id: string;
    codeHash: string;
    salt: string;
    attempts: number;
  }>(
    'otp.getChallenge',
    { challengeId, phoneE164, purpose },
    'app',
    options
  );

  const isValid = verifyOtpCodeHash(
    otpCode.trim(),
    challenge.salt,
    challenge.codeHash,
    getSessionSecret()
  );

  if (!isValid) {
    const inc = await dispatchDbOperation<{ attempts: number; remaining: number }>(
      'otp.incrementAttempts',
      { challengeId },
      'app',
      options
    );
    const remaining =
      typeof inc.remaining === 'number'
        ? inc.remaining
        : Math.max(0, OTP_MAX_ATTEMPTS - (challenge.attempts + 1));

    throw new StoreError(
      `Invalid 6-digit verification code. ${remaining} attempts remaining.`,
      400,
      'OTP_INVALID'
    );
  }
}

export async function completeReservationVerification(
  params: {
    challengeId: string;
    otpCode: string;
    fullName: string;
    countryIso: string;
    phoneNumber: string;
    email?: string;
  },
  options?: StoreBackendOptions
) {
  const validated = validateReservationInput({
    fullName: params.fullName,
    countryIso: params.countryIso,
    phoneNumber: params.phoneNumber,
    email: params.email,
  });
  if (!validated.valid) {
    const firstErr =
      Object.values(validated.errors)[0] || 'Invalid reservation details.';
    throw new StoreError(firstErr, 400, 'VALIDATION_ERROR');
  }

  await verifyOtpBeforeCommit(
    params.challengeId,
    validated.phone.e164,
    'reservation',
    params.otpCode,
    options
  );

  return dispatchDbOperation<{
    status: 'verified_reservation';
    fullName: string;
    phoneE164: string;
    verifiedAt: string;
  }>(
    'reservations.complete',
    {
      challengeId: params.challengeId,
      fullName: validated.fullName,
      dialCode: validated.phone.dialCode,
      countryName: validated.phone.countryName,
      phoneE164: validated.phone.e164,
      email: validated.email,
    },
    'app',
    options
  );
}

export async function completeLoginVerification(
  params: {
    challengeId: string;
    otpCode: string;
    countryIso: string;
    phoneNumber: string;
  },
  options?: StoreBackendOptions
) {
  const phone = normalizePhoneNumber(params.countryIso, params.phoneNumber);
  if (!phone.valid) {
    throw new StoreError(phone.error || 'Invalid phone number.', 400, 'INVALID_PHONE');
  }

  await verifyOtpBeforeCommit(
    params.challengeId,
    phone.e164,
    'login',
    params.otpCode,
    options
  );

  const { user } = await dispatchDbOperation<{ user: UserRecord }>(
    'auth.completeLogin',
    {
      challengeId: params.challengeId,
      phoneE164: phone.e164,
    },
    'app',
    options
  );

  const evaluation = evaluateLoginAccountStatus(user.status);

  if (evaluation.outcome === 'allow_portal') {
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

export async function getPublicInvitationDetails(
  code: string,
  options?: StoreBackendOptions
) {
  const normalized = code.trim().toUpperCase();
  if (!normalized) return null;
  const res = await dispatchDbOperation<{
    invitation: {
      code: string;
      ownerName: string;
      usedCount: number;
      maxUses: number;
      remaining: number;
      isExhausted: boolean;
      status: 'active' | 'exhausted';
    } | null;
  }>('invitations.getPublic', { code: normalized }, 'app', options);

  return res.invitation;
}

export async function redeemInvitationWithOtp(
  params: {
    inviteCode: string;
    challengeId: string;
    otpCode: string;
    fullName: string;
    countryIso: string;
    phoneNumber: string;
  },
  options?: StoreBackendOptions
) {
  const validated = validateReservationInput({
    fullName: params.fullName,
    countryIso: params.countryIso,
    phoneNumber: params.phoneNumber,
  });
  if (!validated.valid) {
    const firstErr =
      Object.values(validated.errors)[0] || 'Invalid registration details.';
    throw new StoreError(firstErr, 400, 'VALIDATION_ERROR');
  }

  const normalizedCode = params.inviteCode.trim().toUpperCase();
  await verifyOtpBeforeCommit(
    params.challengeId,
    validated.phone.e164,
    'invite',
    params.otpCode,
    options
  );

  const { user } = await dispatchDbOperation<{ user: UserRecord }>(
    'invitations.redeem',
    {
      inviteCode: normalizedCode,
      challengeId: params.challengeId,
      fullName: validated.fullName,
      dialCode: validated.phone.dialCode,
      countryName: validated.phone.countryName,
      phoneE164: validated.phone.e164,
    },
    'app',
    options
  );

  const token = signSessionToken(
    { sub: user.id, role: 'user' },
    getSessionSecret()
  );

  return { token, user };
}


export async function registerUserAccount(params: { name: string; email: string; password: string }, options?: StoreBackendOptions) {
  const name = params.name.trim().replace(/\\s+/g, ' ');
  const email = params.email.trim().toLowerCase();
  const password = params.password || '';
  if (name.length < 2 || name.length > 80) throw new StoreError('Name must be between 2 and 80 characters.', 400, 'VALIDATION_ERROR');
  if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]{2,}$/.test(email) || email.length > 160) throw new StoreError('Enter a valid email address.', 400, 'VALIDATION_ERROR');
  if (password.length < 8 || password.length > 128) throw new StoreError('Password must be between 8 and 128 characters.', 400, 'VALIDATION_ERROR');
  const { user } = await dispatchDbOperation<{ user: UserRecord }>('auth.register', { name, email, passwordHash: hashPassword(password) }, 'app', options);
  const token = signSessionToken({ sub: user.id, role: 'user' }, getSessionSecret());
  return { token, user };
}

export async function loginUserAccount(params: { email: string; password: string }, options?: StoreBackendOptions) {
  const email = params.email.trim().toLowerCase();
  const password = params.password || '';
  if (!email || !password || email.length > 160 || password.length > 128) throw new StoreError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  const { user } = await dispatchDbOperation<{ user: UserRecord }>('auth.loginWithPassword', { email, password }, 'app', options);
  const token = signSessionToken({ sub: user.id, role: 'user' }, getSessionSecret());
  return { token, user };
}

export async function requireUserSession(
  authHeader: string | null,
  options?: StoreBackendOptions
): Promise<UserRecord> {
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new StoreError('Authentication required.', 401, 'UNAUTHORIZED');
  }
  const token = authHeader.slice('Bearer '.length).trim();
  const payload = verifySessionToken(token, getSessionSecret());
  if (!payload || payload.role !== 'user') {
    throw new StoreError('Invalid or expired session.', 401, 'UNAUTHORIZED');
  }

  const { user } = await dispatchDbOperation<{ user: UserRecord }>(
    'auth.requireActiveUser',
    { userId: payload.sub },
    'app',
    options
  );
  return user;
}

export async function getUserPortalState(
  userId: string,
  options?: StoreBackendOptions
): Promise<PortalState> {
  return dispatchDbOperation<PortalState>(
    'portal.getState',
    { userId },
    'app',
    options
  );
}

export async function setIntegrationPreference(
  userId: string,
  provider: IntegrationProvider,
  selected: boolean,
  options?: StoreBackendOptions
): Promise<PortalState> {
  if (!INTEGRATION_PROVIDERS.includes(provider)) {
    throw new StoreError(
      'Unsupported integration provider.',
      400,
      'INVALID_PROVIDER'
    );
  }
  return dispatchDbOperation<PortalState>(
    'portal.setIntegrationPreference',
    { userId, provider, selected },
    'app',
    options
  );
}

// --- Admin Auth & Management ---

export async function getAdminAuthStatus(
  options?: StoreBackendOptions
): Promise<{ mode: 'env_passcode' | 'claimed_admin' | 'setup_required' }> {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    return { mode: 'env_passcode' };
  }
  return dispatchDbOperation<{
    mode: 'env_passcode' | 'claimed_admin' | 'setup_required';
  }>('admin.authStatus', {}, 'app', options);
}

export async function setupFirstAdminAccount(
  params: { email: string; name: string; password: string },
  options?: StoreBackendOptions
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
    throw new StoreError(
      'Please enter a valid admin email address.',
      400,
      'VALIDATION_ERROR'
    );
  }
  if (name.length < 2 || name.length > 80) {
    throw new StoreError(
      'Name must be between 2 and 80 characters.',
      400,
      'VALIDATION_ERROR'
    );
  }
  if (password.length < 8 || password.length > 128) {
    throw new StoreError(
      'Password must be at least 8 characters.',
      400,
      'VALIDATION_ERROR'
    );
  }

  const res = await dispatchDbOperation<{
    admin: { id: string; email: string; name: string };
  }>('admin.setupFirst', { email, name, password }, 'app', options);

  const token = signSessionToken(
    { sub: res.admin.id, role: 'admin' },
    getSessionSecret()
  );
  return { token, admin: res.admin };
}

export async function loginAdminAccount(
  params: { email?: string; password: string },
  options?: StoreBackendOptions
) {
  const password = params.password || '';
  const envPass = process.env.ADMIN_PASSCODE?.trim();

  if (envPass) {
    if (!constantTimeEqualString(password, envPass)) {
      throw new StoreError(
        'Invalid admin credentials.',
        401,
        'INVALID_CREDENTIALS'
      );
    }
    const token = signSessionToken(
      { sub: 'adm_env', role: 'admin' },
      getSessionSecret()
    );
    return {
      token,
      admin: {
        id: 'adm_env',
        email: 'admin@egaihive.com',
        name: 'Portal Administrator',
      },
    };
  }

  const res = await dispatchDbOperation<{
    admin: { id: string; email: string; name: string };
  }>(
    'admin.login',
    {
      email: params.email?.trim().toLowerCase() || undefined,
      password,
    },
    'app',
    options
  );

  const token = signSessionToken(
    { sub: res.admin.id, role: 'admin' },
    getSessionSecret()
  );
  return { token, admin: res.admin };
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

export async function getAdminOverview(
  filters: { search?: string; status?: string },
  options?: StoreBackendOptions
) {
  return dispatchDbOperation<{
    users: Array<
      UserRecord & {
        invitedByName: string | null;
        selectedIntegrations: string[];
      }
    >;
    invitations: Array<{
      id: string;
      code: string;
      ownerId: string;
      ownerName: string;
      ownerPhone: string;
      createdAt: string;
      usedCount: number;
      maxUses: number;
      remaining: number;
      isExhausted: boolean;
      status: 'active' | 'exhausted';
    }>;
    counts: {
      total: number;
      pending_reservation: number;
      verified_reservation: number;
      activated: number;
      suspended: number;
    };
  }>(
    'admin.overview',
    {
      search: filters.search ?? '',
      status: filters.status ?? 'all',
    },
    'admin',
    options
  );
}

export async function adminUpdateUserStatus(
  userId: string,
  nextStatus: 'activated' | 'suspended',
  options?: StoreBackendOptions
) {
  if (nextStatus !== 'activated' && nextStatus !== 'suspended') {
    throw new StoreError(
      'Status must be activated or suspended.',
      400,
      'INVALID_STATUS'
    );
  }

  const res = await dispatchDbOperation<{ user: UserRecord }>(
    'admin.updateUserStatus',
    { userId, status: nextStatus },
    'admin',
    options
  );
  return res.user;
}
