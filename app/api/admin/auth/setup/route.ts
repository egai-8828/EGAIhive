import { NextRequest, NextResponse } from 'next/server';
import { setupFirstAdminAccount } from '@/lib/store';
import { handleApiError } from '@/lib/api-response';

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as {
      email?: string;
      name?: string;
      password?: string;
    };

    const res = await setupFirstAdminAccount({
      email: String(body.email ?? ''),
      name: String(body.name ?? ''),
      password: String(body.password ?? ''),
    });

    return NextResponse.json(res, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
