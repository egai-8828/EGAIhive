import { NextRequest, NextResponse } from 'next/server';
import { requestOtpChallenge } from '@/lib/store';
import { handleApiError } from '@/lib/api-response';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      purpose?: 'reservation' | 'login' | 'invite';
      countryIso?: string;
      phoneNumber?: string;
      fullName?: string;
      email?: string;
      inviteCode?: string;
    };

    const purpose = body.purpose;
    if (purpose !== 'reservation' && purpose !== 'login' && purpose !== 'invite') {
      return NextResponse.json(
        { error: 'Invalid verification purpose.', code: 'INVALID_PURPOSE' },
        { status: 400 }
      );
    }

    const result = await requestOtpChallenge({
      purpose,
      countryIso: String(body.countryIso ?? ''),
      phoneNumber: String(body.phoneNumber ?? ''),
      fullName: typeof body.fullName === 'string' ? body.fullName : undefined,
      email: typeof body.email === 'string' ? body.email : undefined,
      inviteCode: typeof body.inviteCode === 'string' ? body.inviteCode : undefined,
    });

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
