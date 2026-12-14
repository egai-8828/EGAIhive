import crypto from 'node:crypto';
import { Pool, PoolConfig } from 'pg';

export interface QueryResultLike<Row = Record<string, unknown>> {
  rows: Row[];
  rowCount: number | null;
}

export interface PoolClientLike {
  query<Row = Record<string, unknown>>(
    text: string,
    values?: unknown[]
  ): Promise<QueryResultLike<Row>>;
  release(err?: Error | boolean): void;
}

export interface PoolLike {
  query<Row = Record<string, unknown>>(
    text: string,
    values?: unknown[]
  ): Promise<QueryResultLike<Row>>;
  connect(): Promise<PoolClientLike>;
  end?: () => Promise<void>;
}

const globalForPg = globalThis as unknown as {
  __egaiHivePgPool?: Pool;
  __egaiHivePgConnStr?: string;
  __egaiHiveSessionSecret?: string;
};

export function getSessionSecret(): string {
  const envSecret = process.env.SESSION_SECRET?.trim();
  if (envSecret && envSecret.length >= 16) {
    return envSecret;
  }
  if (!globalForPg.__egaiHiveSessionSecret) {
    globalForPg.__egaiHiveSessionSecret = crypto.randomBytes(32).toString('hex');
  }
  return globalForPg.__egaiHiveSessionSecret;
}

export function createPgPoolConfig(connectionString: string): PoolConfig {
  const sslDisabled =
    process.env.PGSSLMODE === 'disable' || process.env.DATABASE_SSL === 'false';

  return {
    connectionString,
    max: Number(process.env.PG_POOL_MAX || 10),
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
    statement_timeout: 8_000,
    query_timeout: 8_000,
    ssl: sslDisabled ? undefined : { rejectUnauthorized: true },
  };
}

export function isDatabaseConfigured(): boolean {
  return Boolean(
    process.env.DATABASE_LAMBDA_URL?.trim() || process.env.DATABASE_URL?.trim()
  );
}

export function getPgPool(): Pool {
  const connectionString = process.env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error(
      'DATABASE_URL is not configured. Set DATABASE_LAMBDA_URL or DATABASE_URL.'
    );
  }

  if (
    globalForPg.__egaiHivePgPool &&
    globalForPg.__egaiHivePgConnStr === connectionString
  ) {
    return globalForPg.__egaiHivePgPool;
  }

  if (globalForPg.__egaiHivePgPool) {
    void globalForPg.__egaiHivePgPool.end().catch(() => undefined);
  }

  const pool = new Pool(createPgPoolConfig(connectionString));
  pool.on('error', (err) => {
    console.error('[EGAI Hive PG Pool Error]', err.message);
  });

  globalForPg.__egaiHivePgPool = pool;
  globalForPg.__egaiHivePgConnStr = connectionString;
  return pool;
}

export async function withPgTransaction<T>(
  pool: PoolLike,
  fn: (client: PoolClientLike) => Promise<T>
): Promise<T> {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const result = await fn(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // Ignore rollback error if connection already closed
    }
    throw err;
  } finally {
    client.release();
  }
}

export async function closePgPool(): Promise<void> {
  if (globalForPg.__egaiHivePgPool) {
    const pool = globalForPg.__egaiHivePgPool;
    globalForPg.__egaiHivePgPool = undefined;
    globalForPg.__egaiHivePgConnStr = undefined;
    await pool.end();
  }
}
