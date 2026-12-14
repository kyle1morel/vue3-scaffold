import { DummyDriver, PostgresAdapter, PostgresIntrospector, PostgresQueryCompiler } from 'kysely';

import { createDatabase, includeDeleted } from '#src/db/client';

import type { Compilable } from 'kysely';
import type { Database, TableName } from '#src/db/client';
import type { Build, RowQuery } from '#src/repositories/index';

/** A client built like the app's that compiles queries without running them. */
export const offline: Database = createDatabase({
  createAdapter: () => new PostgresAdapter(),
  createDriver: () => new DummyDriver(),
  createIntrospector: (db) => new PostgresIntrospector(db),
  createQueryCompiler: () => new PostgresQueryCompiler()
});

/** The same client without the soft delete filter. */
export const offlineWithDeleted: Database = includeDeleted(offline);

/**
 * Compiles a query.
 * @param query - The query.
 * @returns Its SQL and parameters.
 */
export const compile = (query: Compilable) => {
  const { sql, parameters } = query.compile();
  return { sql, parameters };
};

/**
 * Compiles what a repository read would run, from the builder a service passed to it.
 * @param table - The repository's table.
 * @param build - The builder.
 * @returns The SQL and parameters.
 */
export const compileBuild = <T extends TableName>(table: T, build: Build<T, unknown>) =>
  compile(build(offline.selectFrom(table).selectAll() as unknown as RowQuery<T>));
