import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { newDb } from 'pg-mem';
import { createHandler } from '../services/database-lambda/src/handler.mjs';
import { createNonceStore } from '../services/database-lambda/src/security.mjs';
import { PoolLike, withPgTransaction } from './db';
import { invokeDatabaseLambda, LambdaClientError } from './lambda-client';
import {
  StoreError,
  adminUpdateUserStatus,
  checkDatabaseHealth,
  completeLoginVerification,
  completeReservationVerification,
  getAdminAuthStatus,
  getAdminOverview,
  getPublicInvitationDetails,
  getUserPortalState,
  loginAdminAccount,
  redeemInvitationWithOtp,
  requestOtpChallenge,
  requireUserSession,
  setIntegrationPreference,
  setupFirstAdminAccount,
} from './store';

const MIGRATION_PATH = path.resolve(
  process.cwd(),
  'database/migrations/001_postgres_initial.sql'
);

function createMemPgPool(): PoolLike & { txEvents: string[] } {
  const mem = newDb();
  let sql = fs.readFileSync(MIGRATION_PATH, 'utf8');
  sql = sql
    .replace(/DO \$\$\s*BEGIN/gi, '')
    .replace(
      /IF NOT EXISTS \([^)]+\) THEN\s*(CREATE TYPE[^;]+;)\s*END IF;/gi,
      '$1'
    )
    .replace(/END\s*\$\$;/gi, '');
  mem.public.none(sql);
  const { Pool } = mem.adapters.createPg();
  const basePool = new Pool();
  const txEvents: string[] = [];

  return {
    txEvents,
    query: (text, values) => basePool.query(text, values),
    async connect() {
      const client = await basePool.connect();
      let txBackup: ReturnType<typeof mem.backup> | null = null;
      return {
        async query(text, values) {
          const normalized = String(text).trim().toUpperCase();
          if (normalized === 'BEGIN') {
            txEvents.push('BEGIN');
            txBackup = mem.backup();
            return { rows: [], rowCount: 0 };
          }
          if (normalized === 'COMMIT') {
            txEvents.push('COMMIT');
            txBackup = null;
            return { rows: [], rowCount: 0 };
          }
          if (normalized === 'ROLLBACK') {
            txEvents.push('ROLLBACK');
            if (txBackup) {
              txBackup.restore();
              txBackup = null;
            }
            return { rows: [], rowCount: 0 };
          }
          return client.query(text, values);
        },
        release() {
          txEvents.push('RELEASE');
          client.release();
        },
      };
    },
  };
}

test('unconfigured database backend fails explicitly without SQLite fallback', async () => {
  const prevUrl = process.env.DATABASE_URL;
  const prevLambda = process.env.DATABASE_LAMBDA_URL;
  delete process.env.DATABASE_URL;
  delete process.env.DATABASE_LAMBDA_URL;

  try {
    await assert.rejects(
      () => checkDatabaseHealth(),
      (err: unknown) =>
        err instanceof StoreError &&
        err.status === 503 &&
        err.code === 'DB_NOT_CONFIGURED'
    );
  } finally {
    if (prevUrl !== undefined) process.env.DATABASE_URL = prevUrl;
    if (prevLambda !== undefined) process.env.DATABASE_LAMBDA_URL = prevLambda;
  }
});

test('PostgreSQL connectivity, transaction rollback, reservation, OTP, login, portal, admin, and 3-use invite limit', async () => {
  const pool = createMemPgPool();
  const opts = { pool };

  // 1. PostgreSQL health check
  const health = await checkDatabaseHealth(opts);
  assert.equal(health.ok, true);
  assert.equal(health.database, 'postgresql');

  // 2. Transaction rollback verification
  await assert.rejects(() =>
    withPgTransaction(pool, async (client) => {
      await client.query(
        `INSERT INTO users (id, full_name, country_code, country_name, phone_e164, email, status, created_at, updated_at)
         VALUES ('usr_tx_rollback', 'Rollback', '+20', 'Egypt', '+201555555555', NULL, 'verified_reservation', NOW(), NOW())`
      );
      throw new Error('Abort transaction');
    })
  );
  const rolledBack = await pool.query(
    'SELECT id FROM users WHERE id = $1',
    ['usr_tx_rollback']
  );
  assert.equal(rolledBack.rowCount, 0);

  // 3. Reserve early access with invalid OTP attempt check first
  const resChallenge = await requestOtpChallenge(
    {
      purpose: 'reservation',
      countryIso: 'EG',
      phoneNumber: '01234567890',
      fullName: 'Salma Hassan',
      email: 'salma@example.com',
    },
    opts
  );
  assert.equal(resChallenge.deliveryMode, 'demo');
  assert.ok(resChallenge.demoOtp);

  // Invalid 6-digit OTP increments attempt counter and throws 400 OTP_INVALID
  await assert.rejects(
    () =>
      completeReservationVerification(
        {
          challengeId: resChallenge.challengeId,
          otpCode: resChallenge.demoOtp === '000000' ? '111111' : '000000',
          fullName: 'Salma Hassan',
          countryIso: 'EG',
          phoneNumber: '01234567890',
          email: 'salma@example.com',
        },
        opts
      ),
    (err: unknown) =>
      err instanceof StoreError &&
      err.status === 400 &&
      err.code === 'OTP_INVALID'
  );

  // Cooldown rate limit rejects rapid duplicate OTP request for same phone
  await assert.rejects(
    () =>
      requestOtpChallenge(
        {
          purpose: 'reservation',
          countryIso: 'EG',
          phoneNumber: '01234567890',
          fullName: 'Salma Hassan',
        },
        opts
      ),
    (err: unknown) =>
      err instanceof StoreError &&
      err.status === 429 &&
      err.code === 'RATE_LIMITED'
  );

  // Valid OTP saves verified reservation
  const reservation = await completeReservationVerification(
    {
      challengeId: resChallenge.challengeId,
      otpCode: resChallenge.demoOtp!,
      fullName: 'Salma Hassan',
      countryIso: 'EG',
      phoneNumber: '01234567890',
      email: 'salma@example.com',
    },
    opts
  );
  assert.equal(reservation.status, 'verified_reservation');

  // 4. Duplicate phone reservation rejected
  await assert.rejects(
    () =>
      requestOtpChallenge(
        {
          purpose: 'reservation',
          countryIso: 'EG',
          phoneNumber: '01234567890',
          fullName: 'Salma Duplicate',
        },
        opts
      ),
    (err: unknown) => err instanceof StoreError && err.status === 409
  );

  // 5. Verified reservation login blocked from portal until activated
  const nadiaResOtp = await requestOtpChallenge(
    {
      purpose: 'reservation',
      countryIso: 'AE',
      phoneNumber: '501112233',
      fullName: 'Nadia Haddad',
      email: 'nadia@example.com',
    },
    opts
  );
  await completeReservationVerification(
    {
      challengeId: nadiaResOtp.challengeId,
      otpCode: nadiaResOtp.demoOtp!,
      fullName: 'Nadia Haddad',
      countryIso: 'AE',
      phoneNumber: '501112233',
      email: 'nadia@example.com',
    },
    opts
  );

  // Reset rate limit timestamp in test DB so Nadia can request login OTP immediately
  await pool.query(
    `UPDATE otp_rate_limits SET last_sent_at = NOW() - INTERVAL '1 minute' WHERE phone_e164 = $1`,
    ['+971501112233']
  );

  const nadiaLoginOtp = await requestOtpChallenge(
    {
      purpose: 'login',
      countryIso: 'AE',
      phoneNumber: '501112233',
    },
    opts
  );
  const nadiaLoginBefore = await completeLoginVerification(
    {
      challengeId: nadiaLoginOtp.challengeId,
      otpCode: nadiaLoginOtp.demoOtp!,
      countryIso: 'AE',
      phoneNumber: '501112233',
    },
    opts
  );
  assert.equal(nadiaLoginBefore.outcome, 'not_activated');
  assert.equal(
    nadiaLoginBefore.message,
    'Your reservation is registered, but your account has not been activated yet.'
  );

  // 6. Admin auth status -> first-run setup -> wrong password -> valid login -> activate Nadia
  const initialAdminStatus = await getAdminAuthStatus(opts);
  assert.equal(initialAdminStatus.mode, 'setup_required');

  const adminRes = await setupFirstAdminAccount(
    {
      email: 'admin@egaihive.com',
      name: 'Lead Admin',
      password: 'AdminPassword!123',
    },
    opts
  );
  assert.ok(adminRes.token);

  const claimedStatus = await getAdminAuthStatus(opts);
  assert.equal(claimedStatus.mode, 'claimed_admin');

  await assert.rejects(
    () =>
      loginAdminAccount(
        { email: 'admin@egaihive.com', password: 'WrongPassword!' },
        opts
      ),
    (err: unknown) => err instanceof StoreError && err.status === 401
  );

  const adminLogin = await loginAdminAccount(
    { email: 'admin@egaihive.com', password: 'AdminPassword!123' },
    opts
  );
  assert.ok(adminLogin.token);

  const overview = await getAdminOverview({ status: 'all' }, opts);
  assert.equal(overview.counts.total, 2);
  const nadia = overview.users.find((u) => u.phoneE164 === '+971501112233');
  assert.ok(nadia);

  const activatedNadia = await adminUpdateUserStatus(nadia.id, 'activated', opts);
  assert.equal(activatedNadia.status, 'activated');

  // Nadia logs in now and receives session token
  await pool.query(
    `UPDATE otp_rate_limits SET last_sent_at = NOW() - INTERVAL '1 minute' WHERE phone_e164 = $1`,
    ['+971501112233']
  );
  const nadiaActivatedOtp = await requestOtpChallenge(
    { purpose: 'login', countryIso: 'AE', phoneNumber: '501112233' },
    opts
  );
  const nadiaSession = await completeLoginVerification(
    {
      challengeId: nadiaActivatedOtp.challengeId,
      otpCode: nadiaActivatedOtp.demoOtp!,
      countryIso: 'AE',
      phoneNumber: '501112233',
    },
    opts
  );
  assert.equal(nadiaSession.outcome, 'activated');
  assert.ok(nadiaSession.token);

  const verifiedUser = await requireUserSession(`Bearer ${nadiaSession.token}`, opts);
  assert.equal(verifiedUser.id, nadia.id);

  // 7. Portal & integration preferences
  const portalBefore = await getUserPortalState(nadia.id, opts);
  assert.equal(portalBefore.invitation.usedCount, 0);
  assert.equal(portalBefore.invitation.remaining, 3);

  const portalAfterPref = await setIntegrationPreference(
    nadia.id,
    'notion',
    true,
    opts
  );
  const notion = portalAfterPref.integrations.find((i) => i.provider === 'notion');
  assert.equal(notion?.selected, true);
  assert.equal(notion?.oauthStatus, 'not_connected');

  // 8. Redeem Nadia's invite 3 times -> 4th rejected
  const inviteCode = portalBefore.invitation.code;
  for (let i = 1; i <= 3; i++) {
    const phone = `050900000${i}`;
    const otp = await requestOtpChallenge(
      {
        purpose: 'invite',
        countryIso: 'SA',
        phoneNumber: phone,
        fullName: `Invitee ${i}`,
        inviteCode,
      },
      opts
    );
    const redeemed = await redeemInvitationWithOtp(
      {
        inviteCode,
        challengeId: otp.challengeId,
        otpCode: otp.demoOtp!,
        fullName: `Invitee ${i}`,
        countryIso: 'SA',
        phoneNumber: phone,
      },
      opts
    );
    assert.equal(redeemed.user.status, 'activated');
  }

  const publicAfterThree = await getPublicInvitationDetails(inviteCode, opts);
  assert.equal(publicAfterThree?.usedCount, 3);
  assert.equal(publicAfterThree?.remaining, 0);
  assert.equal(publicAfterThree?.isExhausted, true);

  await assert.rejects(
    () =>
      requestOtpChallenge(
        {
          purpose: 'invite',
          countryIso: 'SA',
          phoneNumber: '0509000004',
          fullName: 'Invitee 4',
          inviteCode,
        },
        opts
      ),
    (err: unknown) => err instanceof StoreError && err.status === 409
  );

  // 9. Suspending Nadia immediately revokes active session access & blocks login
  await adminUpdateUserStatus(nadia.id, 'suspended', opts);
  await assert.rejects(
    () => requireUserSession(`Bearer ${nadiaSession.token}`, opts),
    (err: unknown) => err instanceof StoreError && err.status === 403
  );

  await pool.query(
    `UPDATE otp_rate_limits SET last_sent_at = NOW() - INTERVAL '1 minute' WHERE phone_e164 = $1`,
    ['+971501112233']
  );
  const suspendedOtp = await requestOtpChallenge(
    { purpose: 'login', countryIso: 'AE', phoneNumber: '501112233' },
    opts
  );
  const suspendedLogin = await completeLoginVerification(
    {
      challengeId: suspendedOtp.challengeId,
      otpCode: suspendedOtp.demoOtp!,
      countryIso: 'AE',
      phoneNumber: '501112233',
    },
    opts
  );
  assert.equal(suspendedLogin.outcome, 'suspended');
});

test('Next.js lambda-client interoperates end-to-end with AWS Lambda handler over signed HTTP requests', async () => {
  const pool = createMemPgPool();
  const nonceStore = createNonceStore();
  const lambdaSecret = 'super-secure-hmac-lambda-secret-value';
  const handler = createHandler({
    poolProvider: () => pool,
    nonceStore,
    getEnv: () => ({
      NODE_ENV: 'test',
      DATABASE_LAMBDA_SECRET: lambdaSecret,
    }),
  });

  const prevFetch = globalThis.fetch;
  const prevUrl = process.env.DATABASE_LAMBDA_URL;
  const prevSecret = process.env.DATABASE_LAMBDA_SECRET;

  process.env.DATABASE_LAMBDA_URL = 'https://lambda.internal.test/invoke';
  process.env.DATABASE_LAMBDA_SECRET = lambdaSecret;

  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    const response = await handler({
      requestContext: { http: { method: init?.method || 'POST' } },
      rawPath: url.pathname,
      headers: init?.headers as Record<string, string>,
      body: String(init?.body ?? ''),
      isBase64Encoded: false,
    });
    return new Response(response.body, {
      status: response.statusCode,
      headers: response.headers,
    });
  }) as typeof fetch;

  try {
    // Valid invocation via store (uses DATABASE_LAMBDA_URL + lambda-client automatically)
    const otp = await requestOtpChallenge({
      purpose: 'reservation',
      countryIso: 'US',
      phoneNumber: '4155550101',
      fullName: 'Alex Mercer',
    });
    const res = await completeReservationVerification({
      challengeId: otp.challengeId,
      otpCode: otp.demoOtp!,
      fullName: 'Alex Mercer',
      countryIso: 'US',
      phoneNumber: '4155550101',
    });
    assert.equal(res.status, 'verified_reservation');

    // Direct admin.overview via lambda-client with 'app' scope must be rejected by Lambda
    await assert.rejects(
      () => invokeDatabaseLambda('admin.overview', {}, 'app'),
      (err: unknown) =>
        err instanceof LambdaClientError &&
        err.status === 403 &&
        err.code === 'ADMIN_SCOPE_REQUIRED'
    );

    // Direct admin.overview with 'admin' scope succeeds and returns Alex Mercer
    const overview = await invokeDatabaseLambda<{ counts: { total: number } }>(
      'admin.overview',
      {},
      'admin'
    );
    assert.equal(overview.counts.total, 1);
  } finally {
    globalThis.fetch = prevFetch;
    if (prevUrl === undefined) delete process.env.DATABASE_LAMBDA_URL;
    else process.env.DATABASE_LAMBDA_URL = prevUrl;
    if (prevSecret === undefined) delete process.env.DATABASE_LAMBDA_SECRET;
    else process.env.DATABASE_LAMBDA_SECRET = prevSecret;
  }
});
