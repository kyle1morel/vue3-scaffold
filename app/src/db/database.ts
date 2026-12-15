import {
  CamelCasePlugin,
  HandleEmptyInListsPlugin,
  Kysely,
  PostgresDialect,
  replaceWithNoncontingentExpression,
  sql
} from 'kysely';
import pg from 'pg';

import { FilterDeletedPlugin } from './plugins/filterDeleted.ts';
import { getDatabaseUrl } from './url.ts';
import { getLogger } from '#src/utils/log';

import type { Transaction } from 'kysely';
import type { DB } from '#src/db/generated/db';

const log = getLogger(import.meta.filename);

// Dates have no time or zone. As a Date, pg would read and write them in the server's zone, which can change the day.
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value);

const pool = new pg.Pool({ connectionString: getDatabaseUrl(), max: Number(process.env.SERVER_DB_POOL_MAX) });
// Without a listener, losing an idle connection would crash the process. The pool replaces it on the next query.
pool.on('error', (error) => log.error(error, 'Idle database connection failed'));

const SCHEMA = 'app';
const plugins = [
  // Postgres rejects `in ()`, so an empty list becomes a condition that matches nothing
  new HandleEmptyInListsPlugin({ strategy: replaceWithNoncontingentExpression }),
  new CamelCasePlugin()
];

/**
 * The Kysely client. It connects on first use, and `db.destroy()` closes its connections.
 */
export const db = new Kysely<DB>({
  dialect: new PostgresDialect({ pool }),
  plugins: [new FilterDeletedPlugin(), ...plugins]
}).withSchema(SCHEMA);

/** The client, or a transaction, which has the same query methods. */
export type Database = Kysely<DB>;
export type TransactionClient = Transaction<DB>;
export type TableName = keyof DB;

/**
 * Gets a client whose queries also see soft deleted rows.
 * @param client - The client or transaction to run the queries on.
 * @returns The same client or transaction without the filter.
 */
export const includeDeleted = (client: Database): Database =>
  plugins.reduce((unfiltered, plugin) => unfiltered.withPlugin(plugin), client.withoutPlugins()).withSchema(SCHEMA);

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
