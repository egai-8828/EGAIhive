import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { newDb } from 'pg-mem';
import { createHandler } from '../src/handler.mjs';
import {
  computeCanonicalSignature,
  createNonceStore,
} from '../src/security.mjs';
import { withTransaction } from '../src/db.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const MIGRATION_PATHS = ['001_postgres_initial.sql', '002_email_password_accounts.sql', '004_account_settings_and_conversations.sql'].map(file => path.resolve(__dirname, '../../../database/migrations/' + file));

const TEST_SECRET = 'test-lambda-hmac-secret-at-least-32-chars';

function createMemPool() {
  const mem = newDb();
  let sql = fs.readFileSync(MIGRATION_PATHS[0], 'utf8');
  sql = sql
    .replace(/DO \$\$\s*BEGIN/gi, '')
    .replace(
      /IF NOT EXISTS \([^)]+\) THEN\s*(CREATE TYPE[^;]+;)\s*END IF;/gi,
      '$1'
    )
    .replace(/END\s*\$\$;/gi, '');
  // pg-mem cannot model PostgreSQL's UNIQUE semantics for multiple NULL phone values.
  sql = sql.replace('phone_e164 TEXT NOT NULL UNIQUE', 'phone_e164 TEXT');
  // Migration 003 adds this enum value in production; include it in the pg-mem base schema.
  sql = sql.replace(/'notion'\s*\n\s*\);/, "'notion',\n      'github'\n    );");
  mem.public.none(sql);
  for (const migrationPath of MIGRATION_PATHS.slice(1)) mem.public.none(fs.readFileSync(migrationPath, 'utf8'));
  const { Pool } = mem.adapters.createPg();
  const basePool = new Pool();

  return {
    query: (...args) => basePool.query(...args),
    async connect() {
      const client = await basePool.connect();
      let txBackup = null;
      return {
        async query(text, values) {
          const normalized = String(text).trim().toUpperCase();
          if (normalized === 'BEGIN') {
            txBackup = mem.backup();
            return { rows: [], rowCount: 0 };
          }
          if (normalized === 'COMMIT') {
            txBackup = null;
            return { rows: [], rowCount: 0 };
          }
          if (normalized === 'ROLLBACK') {
            if (txBackup) {
              txBackup.restore();
              txBackup = null;
            }
            return { rows: [], rowCount: 0 };
          }
          return client.query(text, values);
        },
        release() {
          client.release();
        },
      };
    },
  };
}

function signEvent({
  operation,
  payload = {},
  scope = 'app',
  secret = TEST_SECRET,
  timestamp = String(Date.now()),
  nonce = crypto.randomBytes(16).toString('hex'),
  method = 'POST',
  rawPath = '/',
  overrideBody,
}) {
  const rawBody =
    overrideBody !== undefined
      ? overrideBody
      : JSON.stringify({ operation, payload });
  const signature = computeCanonicalSignature({
    secret,
    timestamp,
    nonce,
    method,
    path: rawPath,
    scope,
    rawBody,
  });

  return {
    requestContext: {
      requestId: `req_${crypto.randomUUID()}`,
      http: { method },
    },
    rawPath,
    headers: {
      'content-type': 'application/json',
      'x-egai-timestamp': timestamp,
      'x-egai-nonce': nonce,
      'x-egai-scope': scope,
      'x-egai-signature': signature,
    },
    body: rawBody,
    isBase64Encoded: false,
  };
}

test('Lambda security enforces HMAC signature, timestamp, nonce replay, size limit, allowlist, and admin scope', async () => {
  const pool = createMemPool();
  const nonceStore = createNonceStore();
  const handler = createHandler({
    poolProvider: () => pool,
    nonceStore,
    getEnv: () => ({ DATABASE_LAMBDA_SECRET: TEST_SECRET }),
  });

  // 1. Valid health request succeeds
  const healthRes = await handler(signEvent({ operation: 'health' }));
  assert.equal(healthRes.statusCode, 200);
  const healthBody = JSON.parse(healthRes.body);
  assert.equal(healthBody.ok, true);
  assert.equal(healthBody.data.database, 'postgresql');

  // 2. Missing or tampered signature -> 401
  const badSigEvent = signEvent({ operation: 'health' });
  badSigEvent.headers['x-egai-signature'] = '0'.repeat(64);
  const badSigRes = await handler(badSigEvent);
  assert.equal(badSigRes.statusCode, 401);
  assert.equal(JSON.parse(badSigRes.body).code, 'INVALID_SIGNATURE');

  // 3. Expired timestamp -> 401
  const staleRes = await handler(
    signEvent({
      operation: 'health',
      timestamp: String(Date.now() - 120_000),
    })
  );
  assert.equal(staleRes.statusCode, 401);
  assert.equal(JSON.parse(staleRes.body).code, 'TIMESTAMP_EXPIRED');

  // 4. Replay nonce -> 401
  const fixedNonce = 'nonce-replay-test-1234567890';
  const firstNonceRes = await handler(
    signEvent({ operation: 'health', nonce: fixedNonce })
  );
  assert.equal(firstNonceRes.statusCode, 200);
  const replayRes = await handler(
    signEvent({ operation: 'health', nonce: fixedNonce })
  );
  assert.equal(replayRes.statusCode, 401);
  assert.equal(JSON.parse(replayRes.body).code, 'REPLAY_DETECTED');

  // 5. Disallowed operation / arbitrary SQL attempt -> 403
  const forbiddenOpRes = await handler(
    signEvent({
      operation: 'sql.execute',
      payload: { query: 'DROP TABLE users' },
    })
  );
  assert.equal(forbiddenOpRes.statusCode, 403);
  assert.equal(JSON.parse(forbiddenOpRes.body).code, 'FORBIDDEN_OPERATION');

  // 6. Admin operation with 'app' scope rejected -> 403
  const badScopeRes = await handler(
    signEvent({
      operation: 'admin.overview',
      payload: {},
      scope: 'app',
    })
  );
  assert.equal(badScopeRes.statusCode, 403);
  assert.equal(JSON.parse(badScopeRes.body).code, 'ADMIN_SCOPE_REQUIRED');

  // 7. Admin operation with 'admin' scope succeeds -> 200
  const adminScopeRes = await handler(
    signEvent({
      operation: 'admin.overview',
      payload: {},
      scope: 'admin',
    })
  );
  assert.equal(adminScopeRes.statusCode, 200);
  assert.equal(JSON.parse(adminScopeRes.body).data.counts.total, 0);

  // 8. Oversized payload > 64KB -> 413
  const hugeBody = JSON.stringify({
    operation: 'health',
    payload: { junk: 'a'.repeat(70_000) },
  });
  const largeRes = await handler(
    signEvent({ operation: 'health', overrideBody: hugeBody })
  );
  assert.equal(largeRes.statusCode, 413);
  assert.equal(JSON.parse(largeRes.body).code, 'PAYLOAD_TOO_LARGE');

  // 9. Malformed JSON -> 400
  const malformedRes = await handler(
    signEvent({ operation: 'health', overrideBody: '{broken json' })
  );
  assert.equal(malformedRes.statusCode, 400);
  assert.equal(JSON.parse(malformedRes.body).code, 'INVALID_JSON');

  // 10. Non-POST method & invalid path rejected
  const getRes = await handler(
    signEvent({ operation: 'health', method: 'GET' })
  );
  assert.equal(getRes.statusCode, 405);
  const badPathRes = await handler(
    signEvent({ operation: 'health', rawPath: '/admin/raw' })
  );
  assert.equal(badPathRes.statusCode, 404);
});

test('Lambda repository executes reservation, OTP, admin activation, invite 3-use limit, and transaction rollback', async () => {
  const pool = createMemPool();
  const nonceStore = createNonceStore();
  const handler = createHandler({
    poolProvider: () => pool,
    nonceStore,
    getEnv: () => ({ DATABASE_LAMBDA_SECRET: TEST_SECRET }),
  });

  async function callLambda(operation, payload, scope = 'app') {
    const res = await handler(signEvent({ operation, payload, scope }));
    return { status: res.statusCode, json: JSON.parse(res.body) };
  }

  // Invalid phone rejected cleanly
  const badPhone = await callLambda('otp.createChallenge', {
    purpose: 'reservation',
    phoneE164: 'invalid-phone',
    codeHash: 'a'.repeat(64),
    salt: 'b'.repeat(32),
  });
  assert.equal(badPhone.status, 400);

  // Create reservation challenge + complete reservation
  const chal1 = await callLambda('otp.createChallenge', {
    purpose: 'reservation',
    phoneE164: '+201234567890',
    codeHash: 'a'.repeat(64),
    salt: 'b'.repeat(32),
  });
  assert.equal(chal1.status, 200);
  const challengeId = chal1.json.data.challengeId;

  const reserved = await callLambda('reservations.complete', {
    challengeId,
    fullName: 'Layla Mansour',
    dialCode: '+20',
    countryName: 'Egypt',
    phoneE164: '+201234567890',
    email: 'layla@example.com',
  });
  assert.equal(reserved.status, 200);
  assert.equal(reserved.json.data.status, 'verified_reservation');

  // Re-using same consumed OTP challenge fails atomically
  const replayChal = await callLambda('reservations.complete', {
    challengeId,
    fullName: 'Layla Replay',
    dialCode: '+20',
    countryName: 'Egypt',
    phoneE164: '+201234567890',
  });
  assert.equal(replayChal.status, 400);
  assert.equal(replayChal.json.code, 'OTP_CONSUMED');

  // Verify transaction rollback leaves zero orphan rows when an error occurs mid-transaction
  await assert.rejects(() =>
    withTransaction(pool, async (client) => {
      await client.query(
        `INSERT INTO users (id, full_name, country_code, country_name, phone_e164, email, status, created_at, updated_at)
         VALUES ('usr_rollback_test', 'Rollback User', '+20', 'Egypt', '+201999999999', NULL, 'verified_reservation', NOW(), NOW())`
      );
      throw new Error('Simulated mid-transaction failure');
    })
  );
  const checkRollback = await pool.query(
    'SELECT id FROM users WHERE id = $1',
    ['usr_rollback_test']
  );
  assert.equal(checkRollback.rowCount, 0);

  // Admin setup & activation
  const adminSetup = await callLambda('admin.setupFirst', {
    email: 'lead@egaihive.com',
    name: 'Lead Admin',
    password: 'StrongPassword!99',
  });
  assert.equal(adminSetup.status, 200);

  const overview = await callLambda('admin.overview', {}, 'admin');
  assert.equal(overview.status, 200);
  const laylaId = overview.json.data.users[0].id;

  const activated = await callLambda(
    'admin.updateUserStatus',
    { userId: laylaId, status: 'activated' },
    'admin'
  );
  assert.equal(activated.status, 200);
  assert.equal(activated.json.data.user.status, 'activated');

  const portal = await callLambda('portal.getState', { userId: laylaId });
  assert.equal(portal.status, 200);
  const inviteCode = portal.json.data.invitation.code;

  // Redeem 3 invitations -> 4th fails
  for (let i = 1; i <= 3; i++) {
    const phoneE164 = `+96650000000${i}`;
    const invChal = await callLambda('otp.createChallenge', {
      purpose: 'invite',
      phoneE164,
      codeHash: 'c'.repeat(64),
      salt: 'd'.repeat(32),
      inviteCode,
    });
    assert.equal(invChal.status, 200);
    const redeemed = await callLambda('invitations.redeem', {
      inviteCode,
      challengeId: invChal.json.data.challengeId,
      fullName: `Guest ${i}`,
      dialCode: '+966',
      countryName: 'Saudi Arabia',
      phoneE164,
    });
    assert.equal(redeemed.status, 200);
    assert.equal(redeemed.json.data.user.status, 'activated');
  }

  const fourth = await callLambda('otp.createChallenge', {
    purpose: 'invite',
    phoneE164: '+966500000004',
    codeHash: 'c'.repeat(64),
    salt: 'd'.repeat(32),
    inviteCode,
  });
  assert.equal(fourth.status, 409);
  assert.equal(fourth.json.code, 'INVITE_EXHAUSTED');
});


test('account settings, password changes and conversations are scoped to the authenticated user', async () => {
  const pool = createMemPool();
  const handler = createHandler({
    poolProvider: () => pool,
    nonceStore: createNonceStore(),
    getEnv: () => ({ DATABASE_LAMBDA_SECRET: TEST_SECRET }),
  });
  async function call(operation, payload) {
    const response = await handler(signEvent({ operation, payload }));
    return { status: response.statusCode, data: JSON.parse(response.body).data, body: JSON.parse(response.body) };
  }
  const password = 'InitialPassword!123';
  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = salt + ':' + crypto.scryptSync(password, salt, 64).toString('hex');
  const registered = await call('auth.register', { name: 'Test User', email: 'test@example.com', passwordHash });
  assert.equal(registered.status, 200);
  const userId = registered.data.user.id;

  const savedSettings = await call('account.updateSettings', {
    userId,
    fullName: 'Updated User',
    username: 'updated_user',
    preferences: { nickname: 'Tester', theme: 'dark', know: 'I build software' },
  });
  assert.equal(savedSettings.status, 200);
  assert.equal(savedSettings.data.profile.fullName, 'Updated User');
  assert.equal(savedSettings.data.profile.username, 'updated_user');
  assert.equal(savedSettings.data.preferences.nickname, 'Tester');

  const fetchedSettings = await call('account.getSettings', { userId });
  assert.equal(fetchedSettings.data.preferences.know, 'I build software');

  const changed = await call('account.changePassword', {
    userId, currentPassword: password, newPassword: 'ChangedPassword!456',
  });
  assert.equal(changed.status, 200);
  const badChange = await call('account.changePassword', {
    userId, currentPassword: password, newPassword: 'AnotherPassword!789',
  });
  assert.equal(badChange.status, 401);

  const savedChat = await call('conversations.save', {
    userId, id: 'chat_test_1', title: 'Persistent chat',
    messages: [{ id: 'm1', role: 'user', content: 'Hello', createdAt: 1 }],
  });
  assert.equal(savedChat.status, 200);
  const listed = await call('conversations.list', { userId });
  assert.equal(listed.data.conversations.length, 1);
  assert.equal(listed.data.conversations[0].messages[0].content, 'Hello');

  const otherUser = await call('auth.register', {
    name: 'Other User', email: 'other@example.com',
    passwordHash: passwordHash,
  });
  const otherId = otherUser.data.user.id;
  const crossUserDelete = await call('conversations.delete', { userId: otherId, id: 'chat_test_1' });
  assert.equal(crossUserDelete.status, 200);
  assert.equal((await call('conversations.list', { userId })).data.conversations.length, 1);

  await call('conversations.clear', { userId });
  assert.equal((await call('conversations.list', { userId })).data.conversations.length, 0);

  const deleted = await call('account.delete', { userId: otherId, password });
  assert.equal(deleted.status, 200);
  const deletedSettings = await call('account.getSettings', { userId: otherId });
  assert.equal(deletedSettings.status, 404);
});
