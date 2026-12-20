import { NextRequest, NextResponse } from 'next/server';
import { changeAccountPassword, requireUserSession } from '@/lib/store';
import { handleApiError } from '@/lib/api-response';

export async function POST(req: NextRequest) {
  try {
    const user = await requireUserSession(req.headers.get('authorization'));
    const body = await req.json() as { currentPassword?: string; newPassword?: string };
    return NextResponse.json(await changeAccountPassword(user.id, String(body.currentPassword || ''), String(body.newPassword || '')));
  } catch (error) { return handleApiError(error); }
}
