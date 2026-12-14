import crypto from 'node:crypto';
import { getPool } from './db.mjs';
import { executeOperation, RepositoryError } from './repository.mjs';
import {
  LambdaSecurityError,
  MAX_REQUEST_BYTES,
  createNonceStore,
  verifySignedRequest,
} from './security.mjs';
import {
  ADMIN_OPERATIONS,
  ValidationError,
  validateEnvelope,
} from './validators.mjs';

function jsonResponse(statusCode, body) {
  return {
    statusCode,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
    body: JSON.stringify(body),
  };
}

export function createHandler({
  poolProvider = getPool,
  nonceStore = createNonceStore(),
  getEnv = () => process.env,
} = {}) {
  return async function handler(event) {
    const startedAt = Date.now();
    const requestId =
      event?.requestContext?.requestId || crypto.randomUUID();
    let operationName = 'unknown';

    try {
      const method = (
        event?.requestContext?.http?.method ||
        event?.httpMethod ||
        'POST'
      ).toUpperCase();

      if (method !== 'POST') {
        return jsonResponse(405, {
          error: 'Method not allowed.',
          code: 'METHOD_NOT_ALLOWED',
        });
      }

      const path = event?.rawPath || event?.path || '/';
      if (path !== '/' && path !== '/invoke') {
        return jsonResponse(404, {
          error: 'Endpoint not found.',
          code: 'NOT_FOUND',
        });
      }

      const rawBody = event?.isBase64Encoded
        ? Buffer.from(event.body || '', 'base64').toString('utf8')
        : String(event?.body || '');

      if (Buffer.byteLength(rawBody, 'utf8') > MAX_REQUEST_BYTES) {
        return jsonResponse(413, {
          error: 'Request payload exceeds maximum allowed size.',
          code: 'PAYLOAD_TOO_LARGE',
        });
      }

      const env = getEnv();
      const auth = verifySignedRequest({
        headers: event?.headers || {},
        method,
        path,
        rawBody,
        secret: env.DATABASE_LAMBDA_SECRET || '',
        nonceStore,
      });

      let parsedBody;
      try {
        parsedBody = rawBody.length > 0 ? JSON.parse(rawBody) : null;
      } catch {
        return jsonResponse(400, {
          error: 'Invalid JSON request payload.',
          code: 'INVALID_JSON',
        });
      }

      const { operation, payload } = validateEnvelope(parsedBody);
      operationName = operation;

      // Protect administrative operations separately via signed scope
      if (ADMIN_OPERATIONS.has(operation) && auth.scope !== 'admin') {
        throw new LambdaSecurityError(
          'Administrative scope is required for this operation.',
          403,
          'ADMIN_SCOPE_REQUIRED'
        );
      }

      const pool = poolProvider();
      const result = await executeOperation(pool, operation, payload, env);

      console.log(
        JSON.stringify({
          level: 'info',
          requestId,
          operation: operationName,
          statusCode: 200,
          durationMs: Date.now() - startedAt,
        })
      );

      return jsonResponse(200, { ok: true, data: result });
    } catch (err) {
      if (
        err instanceof LambdaSecurityError ||
        err instanceof ValidationError ||
        err instanceof RepositoryError
      ) {
        console.log(
          JSON.stringify({
            level: 'warn',
            requestId,
            operation: operationName,
            statusCode: err.statusCode,
            code: err.code,
            durationMs: Date.now() - startedAt,
          })
        );
        return jsonResponse(err.statusCode, {
          error: err.message,
          code: err.code,
        });
      }

      // Never expose database passwords, connection strings, or stack traces
      console.error(
        JSON.stringify({
          level: 'error',
          requestId,
          operation: operationName,
          statusCode: 500,
          durationMs: Date.now() - startedAt,
        })
      );
      return jsonResponse(500, {
        error: 'Internal database service error.',
        code: 'INTERNAL_ERROR',
      });
    }
  };
}

export const handler = createHandler();
