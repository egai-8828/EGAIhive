import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizePhoneNumber,
  validateReservationInput,
  hashOtpCode,
  verifyOtpCodeHash,
  signSessionToken,
  verifySessionToken,
  evaluateLoginAccountStatus,
  evaluateInvitationState,
  checkRateLimitState,
  hashPassword,
  verifyPassword,
} from './domain';

test('normalizePhoneNumber handles national leading zeros and E.164 formatting', () => {
  const eg = normalizePhoneNumber('EG', '01012345678');
  assert.equal(eg.valid, true);
  assert.equal(eg.e164, '+201012345678');

  const sa = normalizePhoneNumber('SA', '+966 55 123 4567');
  assert.equal(sa.valid, true);
  assert.equal(sa.e164, '+966551234567');

  const short = normalizePhoneNumber('US', '123');
  assert.equal(short.valid, false);
});

test('validateReservationInput enforces name, phone, and optional email rules', () => {
  const okNoEmail = validateReservationInput({
    fullName: 'Layla Mansour',
    countryIso: 'AE',
    phoneNumber: '0501234567',
  });
  assert.equal(okNoEmail.valid, true);
  assert.equal(okNoEmail.email, null);
  assert.equal(okNoEmail.phone.e164, '+971501234567');

  const badEmail = validateReservationInput({
    fullName: 'Layla Mansour',
    countryIso: 'AE',
    phoneNumber: '501234567',
    email: 'not-an-email',
  });
  assert.equal(badEmail.valid, false);
  assert.ok(badEmail.errors.email);
});

test('OTP hash and verification never store plaintext and validate strictly', () => {
  const secret = 'test-secret-key';
  const salt = 'random-salt-hex';
  const otp = '482910';
  const hash = hashOtpCode(otp, salt, secret);

  assert.notEqual(hash, otp);
  assert.equal(verifyOtpCodeHash(otp, salt, hash, secret), true);
  assert.equal(verifyOtpCodeHash('482911', salt, hash, secret), false);
  assert.equal(verifyOtpCodeHash('abc123', salt, hash, secret), false);
});

test('session token signing and verification checks signature and expiry', () => {
  const secret = 'session-secret-123';
  const token = signSessionToken({ sub: 'user-1', role: 'user' }, secret, 60);
  const decoded = verifySessionToken(token, secret);
  assert.equal(decoded?.sub, 'user-1');
  assert.equal(decoded?.role, 'user');

  assert.equal(verifySessionToken(token, 'wrong-secret'), null);

  const expired = signSessionToken({ sub: 'user-1', role: 'admin' }, secret, -5);
  assert.equal(verifySessionToken(expired, secret), null);
});

test('evaluateLoginAccountStatus handles activated, reserved, and suspended states', () => {
  assert.equal(evaluateLoginAccountStatus('activated').outcome, 'allow_portal');

  const reserved = evaluateLoginAccountStatus('verified_reservation');
  assert.equal(reserved.outcome, 'not_activated');
  assert.equal(
    reserved.defaultMessage,
    'Your reservation is registered, but your account has not been activated yet.'
  );

  const pending = evaluateLoginAccountStatus('pending_reservation');
  assert.equal(pending.outcome, 'not_activated');

  const suspended = evaluateLoginAccountStatus('suspended');
  assert.equal(suspended.outcome, 'suspended');
});

test('evaluateInvitationState strictly caps at 3 invitations', () => {
  const fresh = evaluateInvitationState(0);
  assert.equal(fresh.remaining, 3);
  assert.equal(fresh.isExhausted, false);
  assert.equal(fresh.status, 'active');

  const twoUsed = evaluateInvitationState(2);
  assert.equal(twoUsed.remaining, 1);
  assert.equal(twoUsed.isExhausted, false);

  const full = evaluateInvitationState(3);
  assert.equal(full.remaining, 0);
  assert.equal(full.isExhausted, true);
  assert.equal(full.status, 'exhausted');

  const clamped = evaluateInvitationState(5);
  assert.equal(clamped.usedCount, 3);
  assert.equal(clamped.remaining, 0);
  assert.equal(clamped.isExhausted, true);
});

test('checkRateLimitState enforces cooldown and window ceiling', () => {
  const now = 1_000_000;
  const cooldownBlocked = checkRateLimitState({
    lastSentAtMs: now - 5_000,
    windowStartMs: now - 5_000,
    requestCount: 1,
    nowMs: now,
  });
  assert.equal(cooldownBlocked.allowed, false);
  assert.ok(cooldownBlocked.retryAfterSec > 0);

  const windowExhausted = checkRateLimitState({
    lastSentAtMs: now - 60_000,
    windowStartMs: now - 120_000,
    requestCount: 6,
    nowMs: now,
  });
  assert.equal(windowExhausted.allowed, false);

  const windowReset = checkRateLimitState({
    lastSentAtMs: now - 1_000_000,
    windowStartMs: now - 1_000_000,
    requestCount: 6,
    nowMs: now,
  });
  assert.equal(windowReset.allowed, true);
  assert.equal(windowReset.resetWindow, true);
});

test('password scrypt hashing verifies correct password only', () => {
  const hashed = hashPassword('StrongHivePass!99');
  assert.equal(verifyPassword('StrongHivePass!99', hashed), true);
  assert.equal(verifyPassword('WrongPass', hashed), false);
});
