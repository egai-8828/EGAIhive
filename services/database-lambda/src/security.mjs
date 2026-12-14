import crypto from 'node:crypto';

export const MAX_REQUEST_BYTES = 65_536;
export const MAX_TIMESTAMP_SKEW_MS = 60_000;
export const NONCE_TTL_MS = 120_000;
export const MAX_NONCE_CACHE_SIZE = 10_000;

export class LambdaSecurityError extends Error {
  constructor(message, statusCode = 401, code = 'UNAUTHORIZED') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function createNonceStore() {
  /** @type {Map<string, number>} */
  const seen = new Map();

  function prune(nowMs) {
    for (const [nonce, expiresAt] of seen.entries()) {
      if (expiresAt <= nowMs) {
        seen.delete(nonce);
      }
    }
    while (seen.size >= MAX_NONCE_CACHE_SIZE) {
      const oldestKey = seen.keys().next().value;
      if (oldestKey === undefined) break;
      seen.delete(oldestKey);
    }
  }

  return {
    consume(nonce, nowMs = Date.now()) {
      prune(nowMs);
      if (seen.has(nonce)) {
        return false;
      }
      seen.set(nonce, nowMs + NONCE_TTL_MS);
      return true;
    },
    size() {
      return seen.size;
    },
  };
}

export function normalizeHeaders(headers) {
  /** @type {Record<string, string>} */
  const out = {};
  if (!headers || typeof headers !== 'object') return out;
  for (const [k, v] of Object.entries(headers)) {
    if (typeof v === 'string') {
      out[k.toLowerCase()] = v;
    }
  }
  return out;
}

export function computeCanonicalSignature({
  secret,
  timestamp,
  nonce,
  method,
  path,
  scope,
  rawBody,
}) {
  const bodyHash = crypto.createHash('sha256').update(rawBody, 'utf8').digest('hex');
  const canonical = `${timestamp}.${nonce}.${method.toUpperCase()}.${path}.${scope}.${bodyHash}`;
  return crypto.createHmac('sha256', secret).update(canonical, 'utf8').digest('hex');
}

export function constantTimeHexEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length || a.length === 0) return false;
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function verifySignedRequest({
  headers,
  method,
  path,
  rawBody,
  secret,
  nonceStore,
  nowMs = Date.now(),
}) {
  if (!secret || secret.trim().length < 16) {
    throw new LambdaSecurityError(
      'Database service authentication is not configured.',
      500,
      'SERVICE_MISCONFIGURED'
    );
  }

  const normHeaders = normalizeHeaders(headers);
  const timestampStr = normHeaders['x-egai-timestamp'] ?? '';
  const nonce = normHeaders['x-egai-nonce'] ?? '';
  const scope = normHeaders['x-egai-scope'] ?? 'app';
  const signature = normHeaders['x-egai-signature'] ?? '';

  if (!/^\d{10,16}$/.test(timestampStr)) {
    throw new LambdaSecurityError('Missing or invalid request timestamp.', 401, 'INVALID_TIMESTAMP');
  }

  const ts = Number(timestampStr);
  if (!Number.isFinite(ts) || Math.abs(nowMs - ts) > MAX_TIMESTAMP_SKEW_MS) {
    throw new LambdaSecurityError('Request timestamp expired or out of window.', 401, 'TIMESTAMP_EXPIRED');
  }

  if (typeof nonce !== 'string' || nonce.length < 16 || nonce.length > 128) {
    throw new LambdaSecurityError('Missing or invalid request nonce.', 401, 'INVALID_NONCE');
  }

  if (scope !== 'app' && scope !== 'admin') {
    throw new LambdaSecurityError('Invalid authorization scope.', 403, 'INVALID_SCOPE');
  }

  const expectedSig = computeCanonicalSignature({
    secret,
    timestamp: timestampStr,
    nonce,
    method,
    path,
    scope,
    rawBody,
  });

  if (!constantTimeHexEqual(signature, expectedSig)) {
    throw new LambdaSecurityError('Invalid request signature.', 401, 'INVALID_SIGNATURE');
  }

  // Consume nonce only after signature verification passes so unauthenticated floods cannot pollute valid nonces
  if (!nonceStore.consume(nonce, nowMs)) {
    throw new LambdaSecurityError('Duplicate request nonce detected.', 401, 'REPLAY_DETECTED');
  }

  return { scope, nonce, timestamp: ts };
}

export function hashPasswordScrypt(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPasswordScrypt(password, storedHash) {
  const parts = String(storedHash).split(':');
  if (parts.length !== 2) return false;
  const [salt, hex] = parts;
  if (!salt || !hex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const expected = Buffer.from(hex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function constantTimeStringEqual(a, b) {
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  if (bufA.length !== bufB.length) {
    crypto.timingSafeEqual(bufA, bufA);
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}
