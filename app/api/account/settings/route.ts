import { NextRequest, NextResponse } from 'next/server';
import { getAccountSettings, requireUserSession, updateAccountSettings } from '@/lib/store';
import { handleApiError } from '@/lib/api-response';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUserSession(req.headers.get('authorization'));
    return NextResponse.json(await getAccountSettings(user.id));
  } catch (error) { return handleApiError(error); }
}

export async function PATCH(req: NextRequest) {
  try {
    const user = await requireUserSession(req.headers.get('authorization'));
    const body = await req.json() as { fullName?: string; username?: string; preferences?: Record<string, string> };
    return NextResponse.json(await updateAccountSettings(user.id, body));
  } catch (error) { return handleApiError(error); }
}
