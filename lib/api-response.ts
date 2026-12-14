import { NextResponse } from 'next/server';
import { StoreError } from './store';

export function handleApiError(err: unknown) {
  if (err instanceof StoreError) {
    return NextResponse.json(
      { error: err.message, code: err.code },
      { status: err.status }
    );
  }
  console.error(
    '[EGAI Hive API Error]',
    err instanceof Error ? err.message : 'Unknown internal error'
  );
  return NextResponse.json(
    { error: 'An unexpected server error occurred.', code: 'INTERNAL_ERROR' },
    { status: 500 }
  );
}
