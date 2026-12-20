import { NextRequest, NextResponse } from 'next/server';
import { getAccountSettings, listUserConversations, requireUserSession } from '@/lib/store';
import { handleApiError } from '@/lib/api-response';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUserSession(req.headers.get('authorization'));
    const [settings, history] = await Promise.all([
      getAccountSettings(user.id),
      listUserConversations(user.id),
    ]);
    return NextResponse.json({
      exportedAt: new Date().toISOString(),
      account: { id: user.id, fullName: user.fullName, email: user.email },
      settings,
      conversations: history.conversations,
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) { return handleApiError(error); }
}
