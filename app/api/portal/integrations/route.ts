import { NextRequest, NextResponse } from 'next/server';
import { requireUserSession, setIntegrationPreference } from '@/lib/store';
import { handleApiError } from '@/lib/api-response';
import { IntegrationProvider } from '@/lib/domain';

export async function POST(req: NextRequest) {
  try {
    const user = await requireUserSession(req.headers.get('authorization'));
    const body = (await req.json()) as {
      provider?: IntegrationProvider;
      selected?: boolean;
    };

    const state = await setIntegrationPreference(
      user.id,
      body.provider as IntegrationProvider,
      Boolean(body.selected)
    );
    return NextResponse.json(state);
  } catch (err) {
    return handleApiError(err);
  }
}
