import { NextRequest, NextResponse } from 'next/server';
import { completeReservationVerification } from '@/lib/store';
import { handleApiError } from '@/lib/api-response';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      challengeId?: string;
      otpCode?: string;
      fullName?: string;
      countryIso?: string;
      phoneNumber?: string;
      email?: string;
    };

    const result = await completeReservationVerification({
      challengeId: String(body.challengeId ?? ''),
      otpCode: String(body.otpCode ?? ''),
      fullName: String(body.fullName ?? ''),
      countryIso: String(body.countryIso ?? ''),
      phoneNumber: String(body.phoneNumber ?? ''),
      email: typeof body.email === 'string' ? body.email : undefined,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
