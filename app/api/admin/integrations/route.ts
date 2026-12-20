import { NextRequest, NextResponse } from 'next/server';
import {
  adminSetIntegrationEnabled,
  getAdminIntegrationCatalog,
  requireAdminSession,
} from '@/lib/store';
import { IntegrationProvider } from '@/lib/domain';
import { handleApiError } from '@/lib/api-response';

export async function GET(req: NextRequest) {
  try {
    requireAdminSession(req.headers.get('authorization'));
    return NextResponse.json(await getAdminIntegrationCatalog());
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(req: NextRequest) {
  try {
    requireAdminSession(req.headers.get('authorization'));
    const body = (await req.json()) as { provider?: string; enabled?: boolean };
    if (typeof body.enabled !== 'boolean' || typeof body.provider !== 'string') {
      return NextResponse.json(
        { error: 'provider and boolean enabled are required.', code: 'VALIDATION_ERROR' },
        { status: 400 }
      );
    }
    const result = await adminSetIntegrationEnabled(
      body.provider as IntegrationProvider,
      body.enabled
    );
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err);
  }
}
