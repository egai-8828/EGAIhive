import { NextRequest, NextResponse } from 'next/server';
import { clearUserConversations, listUserConversations, requireUserSession, saveUserConversation } from '@/lib/store';
import { handleApiError } from '@/lib/api-response';

export async function GET(req: NextRequest) {
  try {
    const user = await requireUserSession(req.headers.get('authorization'));
    return NextResponse.json(await listUserConversations(user.id));
  } catch (error) { return handleApiError(error); }
}

export async function POST(req: NextRequest) {
  try {
    const user = await requireUserSession(req.headers.get('authorization'));
    const body = await req.json() as { id: string; title: string; messages: Array<{ id: string; role: 'user' | 'assistant'; content: string; createdAt: number }> };
    return NextResponse.json(await saveUserConversation(user.id, body), { status: 201 });
  } catch (error) { return handleApiError(error); }
}

export async function DELETE(req: NextRequest) {
  try {
    const user = await requireUserSession(req.headers.get('authorization'));
    return NextResponse.json(await clearUserConversations(user.id));
  } catch (error) { return handleApiError(error); }
}
