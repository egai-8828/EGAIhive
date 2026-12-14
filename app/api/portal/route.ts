import { NextRequest, NextResponse } from 'next/server';
import { getUserPortalState, requireUserSession } from '@/lib/store';
import { handleApiError } from '@/lib/api-response';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUserSession(req.headers.get('authorization'));
    const state = await getUserPortalState(user.id);
    return NextResponse.json(state);
  } catch (err) {
    return handleApiError(err);
  }
}
