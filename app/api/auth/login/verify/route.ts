import { NextRequest, NextResponse } from 'next/server';
import { completeLoginVerification } from '@/lib/store';
import { handleApiError } from '@/lib/api-response';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      challengeId?: string;
      otpCode?: string;
      countryIso?: string;
      phoneNumber?: string;
    };

    const result = await completeLoginVerification({
      challengeId: String(body.challengeId ?? ''),
      otpCode: String(body.otpCode ?? ''),
      countryIso: String(body.countryIso ?? ''),
      phoneNumber: String(body.phoneNumber ?? ''),
    });

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
