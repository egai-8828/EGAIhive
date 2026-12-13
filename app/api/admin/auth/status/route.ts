import { NextResponse } from 'next/server';
import { getAdminAuthStatus } from '@/lib/store';
import { handleApiError } from '@/lib/api-response';

export async function GET() {
  try {
    return NextResponse.json(getAdminAuthStatus());
  } catch (err) {
    return handleApiError(err);
  }
}
