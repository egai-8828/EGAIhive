import { NextRequest, NextResponse } from 'next/server';
import { adminUpdateUserStatus, requireAdminSession } from '@/lib/store';
import { handleApiError } from '@/lib/api-response';

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    requireAdminSession(req.headers.get('authorization'));
    const { id } = await context.params;
    const body = (await req.json()) as { status?: 'activated' | 'suspended' };

    const updated = await adminUpdateUserStatus(
      id,
      body.status as 'activated' | 'suspended'
    );
    return NextResponse.json({ user: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
