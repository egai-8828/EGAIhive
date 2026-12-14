import { NextRequest, NextResponse } from 'next/server';
import { getPublicInvitationDetails, redeemInvitationWithOtp } from '@/lib/store';
import { handleApiError } from '@/lib/api-response';

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const details = await getPublicInvitationDetails(code);
    if (!details) {
      return NextResponse.json(
        { error: 'Invitation link not found.', code: 'INVITE_NOT_FOUND' },
        { status: 404 }
      );
    }
    return NextResponse.json(details);
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await context.params;
    const body = (await req.json()) as {
      challengeId?: string;
      otpCode?: string;
      fullName?: string;
      countryIso?: string;
      phoneNumber?: string;
    };

    const result = await redeemInvitationWithOtp({
      inviteCode: code,
      challengeId: String(body.challengeId ?? ''),
      otpCode: String(body.otpCode ?? ''),
      fullName: String(body.fullName ?? ''),
      countryIso: String(body.countryIso ?? ''),
      phoneNumber: String(body.phoneNumber ?? ''),
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
