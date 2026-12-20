import { NextRequest, NextResponse } from 'next/server';
import { deleteUserAccount, requireUserSession } from '@/lib/store';
import { handleApiError } from '@/lib/api-response';

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireUserSession(req.headers.get('authorization'));
    const body = await req.json() as { password?: string; confirmation?: string };
    if (body.confirmation !== 'DELETE') {
      return NextResponse.json({ error: 'Type DELETE to confirm account removal.', code: 'CONFIRMATION_REQUIRED' }, { status: 400 });
    }
    return NextResponse.json(await deleteUserAccount(user.id, String(body.password || '')));
  } catch (error) { return handleApiError(error); }
}
