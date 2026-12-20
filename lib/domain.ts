import crypto from 'node:crypto';
import { findCountryByIso } from './countries';

export type AccountStatus =
  | 'pending_reservation'
  | 'verified_reservation'
  | 'activated'
  | 'suspended';

export type IntegrationProvider =
  | 'gmail'
  | 'google_calendar'
  | 'google_drive'
  | 'microsoft_outlook'
  | 'slack'
  | 'notion'
  | 'github';

export type InvitationStatus = 'active' | 'exhausted';

export const INTEGRATION_PROVIDERS: IntegrationProvider[] = [
  'gmail',
  'google_calendar',
  'google_drive',
  'microsoft_outlook',
  'slack',
  'notion',
  'github',
];

export const MAX_INVITATIONS_PER_USER = 3;
export const OTP_EXPIRY_MS = 10 * 60 * 1000;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_COOLDOWN_MS = 20 * 1000;
export const OTP_WINDOW_MS = 15 * 60 * 1000;
export const OTP_MAX_REQUESTS_PER_WINDOW = 6;

export interface PhoneNormalizationResult {
  valid: boolean;
  e164: string;
  dialCode: string;
  countryName: string;
  error?: string;
}

export function normalizePhoneNumber(
  countryIso: string,
  rawPhone: string
): PhoneNormalizationResult {
  const country = findCountryByIso(countryIso);
  if (!country) {
    return {
      valid: false,
      e164: '',
      dialCode: '',
      countryName: '',
      error: 'Please select a valid country.',
    };
  }

  const trimmed = rawPhone.trim();
  const digitsOnly = trimmed.replace(/\D/g, '');
  const dialDigits = country.dialCode.replace(/\D/g, '');

  // Strip country dial digits if user pasted full number with dial code
  let nationalDigits = digitsOnly;
  if (trimmed.startsWith('+') && nationalDigits.startsWith(dialDigits)) {
    nationalDigits = nationalDigits.slice(dialDigits.length);
  } else if (
    nationalDigits.startsWith(dialDigits) &&
    nationalDigits.length > 10
  ) {
    nationalDigits = nationalDigits.slice(dialDigits.length);
  }

  // Strip single leading national trunk zero (common in EG, UK, SA, DE, etc.)
  if (nationalDigits.startsWith('0')) {
    nationalDigits = nationalDigits.replace(/^0+/, '');
  }

  const fullDigits = `${dialDigits}${nationalDigits}`;
  if (nationalDigits.length < 6 || fullDigits.length < 8 || fullDigits.length > 15) {
    return {
      valid: false,
      e164: '',
      dialCode: country.dialCode,
      countryName: country.nameEn,
      error: 'Please enter a valid WhatsApp phone number (7 to 15 digits).',
    };
  }

  return {
    valid: true,
    e164: `+${fullDigits}`,
    dialCode: country.dialCode,
    countryName: country.nameEn,
  };
}

export interface ReservationValidationResult {
  valid: boolean;
  fullName: string;
  email: string | null;
  phone: PhoneNormalizationResult;
  errors: Record<string, string>;
}

export function validateReservationInput(input: {
  fullName: string;
  countryIso: string;
  phoneNumber: string;
  email?: string;
}): ReservationValidationResult {
  const errors: Record<string, string> = {};
  const fullName = input.fullName.trim().replace(/\s+/g, ' ');
  if (fullName.length < 2 || fullName.length > 100) {
    errors.fullName = 'Full name must be between 2 and 100 characters.';
  }

  const phone = normalizePhoneNumber(input.countryIso, input.phoneNumber);
  if (!phone.valid && phone.error) {
    errors.phoneNumber = phone.error;
  }

  const rawEmail = (input.email ?? '').trim();
  let normalizedEmail: string | null = null;
  if (rawEmail.length > 0) {
    const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    if (!emailPattern.test(rawEmail) || rawEmail.length > 160) {
      errors.email = 'Please enter a valid email address.';
    } else {
      normalizedEmail = rawEmail.toLowerCase();
    }
  }

  return {
    valid: Object.keys(errors).length === 0,
    fullName,
    email: normalizedEmail,
    phone,
    errors,
  };
}

export function generateOtpCode(): string {
  return String(crypto.randomInt(100000, 1000000));
}

export function hashOtpCode(otp: string, salt: string, secret: string): string {
  return crypto
    .createHmac('sha256', secret)
    .update(`${salt}:${otp}`)
    .digest('hex');
}

export function verifyOtpCodeHash(
  otp: string,
  salt: string,
  expectedHash: string,
  secret: string
): boolean {
  if (!/^\d{6}$/.test(otp)) {
    return false;
  }
  const actualHash = hashOtpCode(otp, salt, secret);
  const actualBuf = Buffer.from(actualHash, 'hex');
  const expectedBuf = Buffer.from(expectedHash, 'hex');
  if (actualBuf.length !== expectedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, hex] = parts;
  if (!salt || !hex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function constantTimeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) {
    // Compare dummy buffer to keep constant work when lengths differ
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

export interface SessionPayload {
  sub: string;
  role: 'user' | 'admin';
  exp: number;
}

export function signSessionToken(
  payload: Omit<SessionPayload, 'exp'>,
  secret: string,
  ttlSeconds = 60 * 60 * 12
): string {
  const fullPayload: SessionPayload = {
    ...payload,
    exp: Math.floor(Date.now() / 1000) + ttlSeconds,
  };
  const encoded = Buffer.from(JSON.stringify(fullPayload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64url');
  return `${encoded}.${sig}`;
}

export function verifySessionToken(
  token: string,
  secret: string
): SessionPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64url');
  if (!constantTimeEqualString(sig, expectedSig)) {
    return null;
  }
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, 'base64url').toString('utf8')
    ) as SessionPayload;
    if (
      !parsed ||
      typeof parsed.sub !== 'string' ||
      (parsed.role !== 'user' && parsed.role !== 'admin') ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (parsed.exp < Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export interface LoginEvaluation {
  outcome: 'allow_portal' | 'not_activated' | 'suspended';
  messageKey: 'activated' | 'reservation_pending' | 'suspended';
  defaultMessage: string;
}

export function evaluateLoginAccountStatus(status: AccountStatus): LoginEvaluation {
  if (status === 'activated') {
    return {
      outcome: 'allow_portal',
      messageKey: 'activated',
      defaultMessage: 'Account activated.',
    };
  }
  if (status === 'suspended') {
    return {
      outcome: 'suspended',
      messageKey: 'suspended',
      defaultMessage:
        'Your account has been suspended. Please contact support@egaihive.com for assistance.',
    };
  }
  return {
    outcome: 'not_activated',
    messageKey: 'reservation_pending',
    defaultMessage:
      'Your reservation is registered, but your account has not been activated yet.',
  };
}

export interface InvitationSummary {
  usedCount: number;
  maxUses: number;
  remaining: number;
  isExhausted: boolean;
  status: InvitationStatus;
}

export function evaluateInvitationState(
  usedCount: number,
  maxUses = MAX_INVITATIONS_PER_USER
): InvitationSummary {
  const clampedUsed = Math.max(0, Math.min(maxUses, usedCount));
  const remaining = Math.max(0, maxUses - clampedUsed);
  const isExhausted = remaining === 0;
  return {
    usedCount: clampedUsed,
    maxUses,
    remaining,
    isExhausted,
    status: isExhausted ? 'exhausted' : 'active',
  };
}

export function checkRateLimitState(params: {
  lastSentAtMs: number | null;
  windowStartMs: number | null;
  requestCount: number;
  nowMs: number;
}): { allowed: boolean; retryAfterSec: number; resetWindow: boolean } {
  const { lastSentAtMs, windowStartMs, requestCount, nowMs } = params;

  if (lastSentAtMs !== null && nowMs - lastSentAtMs < OTP_COOLDOWN_MS) {
    const retryAfterSec = Math.ceil((OTP_COOLDOWN_MS - (nowMs - lastSentAtMs)) / 1000);
    return { allowed: false, retryAfterSec, resetWindow: false };
  }

  const isWindowExpired =
    windowStartMs === null || nowMs - windowStartMs >= OTP_WINDOW_MS;

  if (isWindowExpired) {
    return { allowed: true, retryAfterSec: 0, resetWindow: true };
  }

  if (requestCount >= OTP_MAX_REQUESTS_PER_WINDOW) {
    const retryAfterSec = Math.ceil(
      (OTP_WINDOW_MS - (nowMs - windowStartMs)) / 1000
    );
    return { allowed: false, retryAfterSec, resetWindow: false };
  }

  return { allowed: true, retryAfterSec: 0, resetWindow: false };
}

export function generateInviteCode(): string {
  const bytes = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `HIVE-${bytes.slice(0, 4)}-${bytes.slice(4, 8)}`;
}
