import { CamelCasePlugin, HandleEmptyInListsPlugin, Kysely, replaceWithNoncontingentExpression } from 'kysely';
import pg from 'pg';

import { FilterDeletedPlugin } from './plugins/filterDeleted.ts';

import type { Dialect, Transaction } from 'kysely';
import type { DB } from '#src/db/generated/db';

// Dates have no time or zone. As a Date, pg would read and write them in the server's zone, which can change the day.
pg.types.setTypeParser(pg.types.builtins.DATE, (value) => value);

const SCHEMA = 'app';
const plugins = [
  // Postgres rejects `in ()`, so an empty list becomes a condition that matches nothing
  new HandleEmptyInListsPlugin({ strategy: replaceWithNoncontingentExpression }),
  new CamelCasePlugin()
];

/** The client, or a transaction, which has the same query methods. */
export type Database = Kysely<DB>;
export type TransactionClient = Transaction<DB>;
export type TableName = keyof DB;

/**
 * Builds a Kysely client for the app schema, which hides soft deleted rows.
 * @param dialect - How to reach the database.
 * @returns The client.
 */
export const createDatabase = (dialect: Dialect): Database =>
  new Kysely<DB>({ dialect, plugins: [new FilterDeletedPlugin(), ...plugins] }).withSchema(SCHEMA);

/**
 * Gets a client whose queries also see soft deleted rows.
 * @param client - The client or transaction to run the queries on.
 * @returns The same client or transaction without the filter.
 */
export const includeDeleted = (client: Database): Database =>
  plugins.reduce((unfiltered, plugin) => unfiltered.withPlugin(plugin), client.withoutPlugins()).withSchema(SCHEMA);
