import { NextRequest, NextResponse } from 'next/server';
import { loginAdminAccount } from '@/lib/store';
import { handleApiError } from '@/lib/api-response';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      email?: string;
      password?: string;
    };

    const res = await loginAdminAccount({
      email: typeof body.email === 'string' ? body.email : undefined,
      password: String(body.password ?? ''),
    });

    return NextResponse.json(res);
  } catch (err) {
    return handleApiError(err);
  }
}
