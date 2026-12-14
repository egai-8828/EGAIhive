import { NextRequest, NextResponse } from 'next/server';
import { getAdminOverview, requireAdminSession } from '@/lib/store';
import { handleApiError } from '@/lib/api-response';

export async function GET(req: NextRequest) {
  try {
    requireAdminSession(req.headers.get('authorization'));
    const search = req.nextUrl.searchParams.get('search') ?? '';
    const status = req.nextUrl.searchParams.get('status') ?? 'all';
    const data = await getAdminOverview({ search, status });
    return NextResponse.json(data);
  } catch (err) {
    return handleApiError(err);
  }
}
