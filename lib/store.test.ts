import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import {
  requestOtpChallenge,
  completeReservationVerification,
  completeLoginVerification,
  redeemInvitationWithOtp,
  getUserPortalState,
  setIntegrationPreference,
  setupFirstAdminAccount,
  adminUpdateUserStatus,
  getPublicInvitationDetails,
  StoreError,
} from './store';

const tempDbPath = path.join(os.tmpdir(), `egai-hive-test-${Date.now()}.db`);

test.after(() => {
  for (const suffix of ['', '-wal', '-shm']) {
    const file = `${tempDbPath}${suffix}`;
    if (fs.existsSync(file)) {
      fs.unlinkSync(file);
    }
  }
});

test('full reservation, admin activation, portal integration preference, and atomic 3-use invite limit', async () => {
  // 1. Reserve early access
  const resChallenge = await requestOtpChallenge(
    {
      purpose: 'reservation',
      countryIso: 'EG',
      phoneNumber: '01234567890',
      fullName: 'Salma Hassan',
      email: 'salma@example.com',
    },
    tempDbPath
  );
  assert.equal(resChallenge.deliveryMode, 'demo');
  assert.ok(resChallenge.demoOtp);

  const reservation = completeReservationVerification(
    {
      challengeId: resChallenge.challengeId,
      otpCode: resChallenge.demoOtp!,
      fullName: 'Salma Hassan',
      countryIso: 'EG',
      phoneNumber: '01234567890',
      email: 'salma@example.com',
    },
    tempDbPath
  );
  assert.equal(reservation.status, 'verified_reservation');

  // 2. Duplicate phone reservation rejected
  await assert.rejects(
    () =>
      requestOtpChallenge(
        {
          purpose: 'reservation',
          countryIso: 'EG',
          phoneNumber: '01234567890',
          fullName: 'Salma Duplicate',
        },
        tempDbPath
      ),
    (err: unknown) => err instanceof StoreError && err.status === 409
  );

  // 3. Wait 0 cooldown bypass not needed for a fresh login check? Wait: same phone has 20s cooldown!
  // Let's test login on seeded Nadia (verified_reservation) to verify non-activated block cleanly
  const nadiaOtp = await requestOtpChallenge(
    {
      purpose: 'login',
      countryIso: 'AE',
      phoneNumber: '501112233',
    },
    tempDbPath
  );
  const nadiaLogin = completeLoginVerification(
    {
      challengeId: nadiaOtp.challengeId,
      otpCode: nadiaOtp.demoOtp!,
      countryIso: 'AE',
      phoneNumber: '501112233',
    },
    tempDbPath
  );
  assert.equal(nadiaLogin.outcome, 'not_activated');
  assert.equal(
    nadiaLogin.message,
    'Your reservation is registered, but your account has not been activated yet.'
  );

  // 4. Suspended login check on seeded Omar
  const omarOtp = await requestOtpChallenge(
    {
      purpose: 'login',
      countryIso: 'EG',
      phoneNumber: '1112223344',
    },
    tempDbPath
  );
  const omarLogin = completeLoginVerification(
    {
      challengeId: omarOtp.challengeId,
      otpCode: omarOtp.demoOtp!,
      countryIso: 'EG',
      phoneNumber: '1112223344',
    },
    tempDbPath
  );
  assert.equal(omarLogin.outcome, 'suspended');

  // 5. Admin first-run setup + activate Nadia
  const adminRes = setupFirstAdminAccount(
    { email: 'admin@egaihive.com', name: 'Lead Admin', password: 'AdminPassword!123' },
    tempDbPath
  );
  assert.ok(adminRes.token);

  const activatedNadia = adminUpdateUserStatus('usr_reserved_nadia', 'activated', tempDbPath);
  assert.equal(activatedNadia.status, 'activated');

  const portalBefore = getUserPortalState('usr_reserved_nadia', tempDbPath);
  assert.equal(portalBefore.invitation.usedCount, 0);
  assert.equal(portalBefore.invitation.remaining, 3);

  const portalAfterPref = setIntegrationPreference(
    'usr_reserved_nadia',
    'notion',
    true,
    tempDbPath
  );
  const notion = portalAfterPref.integrations.find((i) => i.provider === 'notion');
  assert.equal(notion?.selected, true);
  assert.equal(notion?.oauthStatus, 'not_connected');

  // 6. Redeem Nadia's invite 3 times -> 4th must fail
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
      tempDbPath
    );
    const redeemed = redeemInvitationWithOtp(
      {
        inviteCode,
        challengeId: otp.challengeId,
        otpCode: otp.demoOtp!,
        fullName: `Invitee ${i}`,
        countryIso: 'SA',
        phoneNumber: phone,
      },
      tempDbPath
    );
    assert.equal(redeemed.user.status, 'activated');
  }

  const publicAfterThree = getPublicInvitationDetails(inviteCode, tempDbPath);
  assert.equal(publicAfterThree?.usedCount, 3);
  assert.equal(publicAfterThree?.remaining, 0);
  assert.equal(publicAfterThree?.isExhausted, true);

  // 4th visitor must be rejected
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
        tempDbPath
      ),
    (err: unknown) => err instanceof StoreError && err.status === 409
  );
});
