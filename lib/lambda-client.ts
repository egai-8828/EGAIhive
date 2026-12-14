import crypto from 'node:crypto';

export type LambdaScope = 'app' | 'admin';

export class LambdaClientError extends Error {
  status: number;
  code: string;

  constructor(message: string, status = 502, code = 'LAMBDA_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function computeLambdaSignature(params: {
  secret: string;
  timestamp: string;
  nonce: string;
  method: string;
  path: string;
  scope: LambdaScope;
  rawBody: string;
}): string {
  const bodyHash = crypto
    .createHash('sha256')
    .update(params.rawBody, 'utf8')
    .digest('hex');
  const canonical = `${params.timestamp}.${params.nonce}.${params.method.toUpperCase()}.${params.path}.${params.scope}.${bodyHash}`;
  return crypto
    .createHmac('sha256', params.secret)
    .update(canonical, 'utf8')
    .digest('hex');
}

export async function invokeDatabaseLambda<T = Record<string, unknown>>(
  operation: string,
  payload: Record<string, unknown>,
  scope: LambdaScope = 'app'
): Promise<T> {
  const endpoint = process.env.DATABASE_LAMBDA_URL?.trim();
  const secret = process.env.DATABASE_LAMBDA_SECRET?.trim();

  if (!endpoint) {
    throw new LambdaClientError(
      'DATABASE_LAMBDA_URL is not configured.',
      503,
      'DB_NOT_CONFIGURED'
    );
  }
  if (!secret || secret.length < 16) {
    throw new LambdaClientError(
      'DATABASE_LAMBDA_SECRET must be configured when DATABASE_LAMBDA_URL is set.',
      500,
      'LAMBDA_MISCONFIGURED'
    );
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(endpoint);
  } catch {
    throw new LambdaClientError(
      'DATABASE_LAMBDA_URL is not a valid URL.',
      500,
      'LAMBDA_MISCONFIGURED'
    );
  }

  const path = parsedUrl.pathname || '/';
  const rawBody = JSON.stringify({ operation, payload });
  const timestamp = String(Date.now());
  const nonce = crypto.randomBytes(16).toString('hex');
  const signature = computeLambdaSignature({
    secret,
    timestamp,
    nonce,
    method: 'POST',
    path,
    scope,
    rawBody,
  });

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json; charset=utf-8',
        'x-egai-timestamp': timestamp,
        'x-egai-nonce': nonce,
        'x-egai-scope': scope,
        'x-egai-signature': signature,
      },
      body: rawBody,
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
  } catch (err) {
    const isTimeout =
      err instanceof Error &&
      (err.name === 'TimeoutError' || err.name === 'AbortError');
    throw new LambdaClientError(
      isTimeout
        ? 'Database service timed out.'
        : 'Unable to reach database service.',
      503,
      isTimeout ? 'LAMBDA_TIMEOUT' : 'LAMBDA_UNREACHABLE'
    );
  }

  let parsed: {
    ok?: boolean;
    data?: T;
    error?: string;
    code?: string;
  } | null = null;

  try {
    parsed = (await response.json()) as {
      ok?: boolean;
      data?: T;
      error?: string;
      code?: string;
    };
  } catch {
    throw new LambdaClientError(
      'Database service returned an invalid response.',
      502,
      'LAMBDA_BAD_RESPONSE'
    );
  }

  if (!response.ok || !parsed?.ok) {
    throw new LambdaClientError(
      parsed?.error || 'Database service rejected the request.',
      response.status || 502,
      parsed?.code || 'LAMBDA_ERROR'
    );
  }

  return parsed.data as T;
}
