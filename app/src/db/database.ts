import { sql } from 'kysely';
import pg from 'pg';

import { createDatabase } from './client.ts';
import { GuardedPostgresDialect } from './dialect.ts';
import { getDatabaseUrl } from './url.ts';
import { getLogger } from '#src/utils/log';

export * from './client.ts';

const log = getLogger(import.meta.filename);

const pool = new pg.Pool({ connectionString: getDatabaseUrl(), max: Number(process.env.SERVER_DB_POOL_MAX) });
// Without a listener, losing an idle connection would crash the process. The pool replaces it on the next query.
pool.on('error', (error) => log.error(error, 'Idle database connection failed'));

/**
 * The Kysely client. It connects on first use, and `db.destroy()` closes its connections.
 */
export const db = createDatabase(new GuardedPostgresDialect({ pool }));

/**
 * Checks the health of the database by executing a simple query.
 * @returns A promise that resolves to `true` if the database is healthy, or
 * `false` if the health check fails.
 * Will log an error and return `false` if the database is not healthy.
 */
export async function checkDatabaseHealth(): Promise<boolean> {
  try {
    const { rows } = await sql<{ result: number }>`SELECT 1 AS result`.execute(db);
    log.debug('Database is healthy');
    return rows[0]?.result === 1;
  } catch (error) {
    log.error(error, 'Database is unhealthy');
    return false;
  }
}
