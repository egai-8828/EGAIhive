export const ALLOWED_OPERATIONS = new Set([
  'health',
  'auth.register',
  'auth.loginWithPassword',
  'otp.createChallenge',
  'otp.getChallenge',
  'otp.incrementAttempts',
  'reservations.complete',
  'auth.completeLogin',
  'auth.requireActiveUser',
  'account.getSettings',
  'account.updateSettings',
  'account.changePassword',
  'account.delete',
  'conversations.list',
  'conversations.save',
  'conversations.delete',
  'conversations.clear',
  'invitations.getPublic',
  'invitations.redeem',
  'portal.getState',
  'portal.setIntegrationPreference',
  'admin.authStatus',
  'admin.setupFirst',
  'admin.login',
  'admin.overview',
  'admin.updateUserStatus',
  'admin.integrations.list',
  'admin.integrations.update',
]);

export const ADMIN_OPERATIONS = new Set([
  'admin.overview',
  'admin.updateUserStatus',
  'admin.integrations.list',
  'admin.integrations.update',
]);

export const INTEGRATION_PROVIDERS = [
  'gmail',
  'google_calendar',
  'google_drive',
  'microsoft_outlook',
  'slack',
  'notion',
  'github',
];

export const OTP_PURPOSES = new Set(['reservation', 'login', 'invite']);

export class ValidationError extends Error {
  constructor(message, statusCode = 400, code = 'VALIDATION_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function assertNonEmptyString(val, field, maxLen = 256) {
  if (typeof val !== 'string' || val.trim().length === 0 || val.length > maxLen) {
    throw new ValidationError(`Invalid or missing field: ${field}.`);
  }
  return val.trim();
}

export function assertE164(val, field = 'phoneE164') {
  const s = assertNonEmptyString(val, field, 20);
  if (!/^\+[1-9]\d{7,14}$/.test(s)) {
    throw new ValidationError(`Invalid E.164 phone format for ${field}.`);
  }
  return s;
}

export function assertPurpose(val) {
  const s = assertNonEmptyString(val, 'purpose', 20);
  if (!OTP_PURPOSES.has(s)) {
    throw new ValidationError('Invalid verification purpose.');
  }
  return s;
}

export function assertOptionalEmail(val) {
  if (val === undefined || val === null || val === '') return null;
  if (typeof val !== 'string' || val.length > 160) {
    throw new ValidationError('Invalid email address.');
  }
  const normalized = val.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalized)) {
    throw new ValidationError('Invalid email address.');
  }
  return normalized;
}

export function assertProvider(val) {
  const s = assertNonEmptyString(val, 'provider', 32);
  if (!INTEGRATION_PROVIDERS.includes(s)) {
    throw new ValidationError('Unsupported integration provider.');
  }
  return s;
}

export function validateEnvelope(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    throw new ValidationError('Request body must be a JSON object.');
  }
  const { operation, payload } = body;
  if (typeof operation !== 'string' || !ALLOWED_OPERATIONS.has(operation)) {
    throw new ValidationError('Operation is not permitted.', 403, 'FORBIDDEN_OPERATION');
  }
  if (payload !== undefined && (typeof payload !== 'object' || payload === null || Array.isArray(payload))) {
    throw new ValidationError('Payload must be a JSON object.');
  }
  return {
    operation,
    payload: payload ?? {},
  };
}
