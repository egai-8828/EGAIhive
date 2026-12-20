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
  constantTimeEqualString,
  hashPassword,
  signSessionToken,
  verifySessionToken,
} from './domain';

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

export async function registerUserAccount(params: { name: string; email: string; password: string }, options?: StoreBackendOptions) {
  const name = params.name.trim().replace(/\s+/g, ' ');
  const email = params.email.trim().toLowerCase();
  const password = params.password || '';
  if (name.length < 2 || name.length > 80) throw new StoreError('Name must be between 2 and 80 characters.', 400, 'VALIDATION_ERROR');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 160) throw new StoreError('Enter a valid email address.', 400, 'VALIDATION_ERROR');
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


export interface AccountSettings {
  profile: { id: string; fullName: string; email: string | null; username: string };
  preferences: Record<string, string>;
}

export interface StoredConversation {
  id: string;
  title: string;
  messages: Array<{ id: string; role: 'user' | 'assistant'; content: string; createdAt: number }>;
  createdAt: string;
  updatedAt: string;
}

export async function getAccountSettings(userId: string, options?: StoreBackendOptions): Promise<AccountSettings> {
  return dispatchDbOperation<AccountSettings>('account.getSettings', { userId }, 'app', options);
}

export async function updateAccountSettings(
  userId: string,
  params: { fullName?: string; username?: string; preferences?: Record<string, string> },
  options?: StoreBackendOptions
): Promise<AccountSettings> {
  if (params.fullName !== undefined) {
    const name = params.fullName.trim().replace(/\s+/g, ' ');
    if (name.length < 2 || name.length > 80) throw new StoreError('Name must be between 2 and 80 characters.', 400, 'VALIDATION_ERROR');
    params.fullName = name;
  }
  if (params.username !== undefined && params.username !== '' && !/^[A-Za-z0-9_]{3,30}$/.test(params.username)) {
    throw new StoreError('Username must be 3–30 letters, numbers or underscores.', 400, 'INVALID_USERNAME');
  }
  return dispatchDbOperation<AccountSettings>('account.updateSettings', { userId, ...params }, 'app', options);
}

export async function deleteUserAccount(userId: string, password: string, options?: StoreBackendOptions): Promise<{ deleted: boolean }> {
  return dispatchDbOperation<{ deleted: boolean }>('account.delete', { userId, password }, 'app', options);
}

export async function changeAccountPassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
  options?: StoreBackendOptions
): Promise<{ changed: boolean }> {
  if (newPassword.length < 8 || newPassword.length > 128) throw new StoreError('New password must be 8–128 characters.', 400, 'INVALID_PASSWORD');
  return dispatchDbOperation<{ changed: boolean }>('account.changePassword', { userId, currentPassword, newPassword }, 'app', options);
}

export async function listUserConversations(userId: string, options?: StoreBackendOptions): Promise<{ conversations: StoredConversation[] }> {
  return dispatchDbOperation<{ conversations: StoredConversation[] }>('conversations.list', { userId }, 'app', options);
}

export async function saveUserConversation(
  userId: string,
  conversation: { id: string; title: string; messages: StoredConversation['messages'] },
  options?: StoreBackendOptions
): Promise<{ conversation: StoredConversation }> {
  if (!conversation.id || conversation.id.length > 80 || !Array.isArray(conversation.messages) || conversation.messages.length > 200) {
    throw new StoreError('Invalid conversation.', 400, 'INVALID_CONVERSATION');
  }
  return dispatchDbOperation<{ conversation: StoredConversation }>('conversations.save', { userId, ...conversation }, 'app', options);
}

export async function clearUserConversations(userId: string, options?: StoreBackendOptions): Promise<{ cleared: boolean }> {
  return dispatchDbOperation<{ cleared: boolean }>('conversations.clear', { userId }, 'app', options);
}

export async function deleteUserConversation(userId: string, id: string, options?: StoreBackendOptions): Promise<{ deleted: boolean }> {
  return dispatchDbOperation<{ deleted: boolean }>('conversations.delete', { userId, id }, 'app', options);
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

export async function getAdminIntegrationCatalog(options?: StoreBackendOptions) {
  return dispatchDbOperation<{
    integrations: Array<{
      provider: IntegrationProvider;
      displayName: string;
      description: string;
      category: string;
      enabled: boolean;
      scopes: string[];
      updatedAt: string | null;
    }>;
  }>('admin.integrations.list', {}, 'admin', options);
}

export async function adminSetIntegrationEnabled(
  provider: IntegrationProvider,
  enabled: boolean,
  options?: StoreBackendOptions
) {
  if (!INTEGRATION_PROVIDERS.includes(provider)) {
    throw new StoreError('Unsupported integration provider.', 400, 'INVALID_PROVIDER');
  }
  return dispatchDbOperation<{
    integration: {
      provider: IntegrationProvider;
      displayName: string;
      description: string;
      category: string;
      enabled: boolean;
      scopes: string[];
      updatedAt: string | null;
    };
  }>('admin.integrations.update', { provider, enabled }, 'admin', options);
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
