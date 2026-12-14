import pg from 'pg';

const { Pool } = pg;

let cachedPool = null;

export function createPoolConfigFromEnv(env = process.env) {
  const connectionString = env.DATABASE_URL?.trim();
  if (!connectionString) {
    throw new Error('DATABASE_URL environment variable is required.');
  }

  const sslDisabled =
    env.PGSSLMODE === 'disable' || env.DATABASE_SSL === 'false';

  return {
    connectionString,
    max: Number(env.PG_POOL_MAX || 5),
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 5_000,
    statement_timeout: 8_000,
    query_timeout: 8_000,
    ssl: sslDisabled ? undefined : { rejectUnauthorized: true },
  };
}

export function getPool() {
  if (!cachedPool) {
    cachedPool = new Pool(createPoolConfigFromEnv());
    cachedPool.on('error', (err) => {
      console.error(
        JSON.stringify({
          level: 'error',
          event: 'pg_pool_idle_error',
          message: err instanceof Error ? err.message : 'Unexpected pool error',
        })
      );
    });
  }
  return cachedPool;
}

export async function withTransaction(pool, fn) {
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
      // Ignore rollback error on broken connection
    }
    throw err;
  } finally {
    client.release();
  }
}
