import { NextRequest, NextResponse } from 'next/server';
import { deleteUserConversation, requireUserSession } from '@/lib/store';
import { handleApiError } from '@/lib/api-response';

export async function DELETE(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  try {
    const user = await requireUserSession(req.headers.get('authorization'));
    const { id } = await context.params;
    return NextResponse.json(await deleteUserConversation(user.id, id));
  } catch (error) { return handleApiError(error); }
}
