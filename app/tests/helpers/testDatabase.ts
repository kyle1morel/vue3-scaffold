import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { PGLiteSocketServer } from '@electric-sql/pglite-socket';
import { Kysely, PostgresDialect, sql } from 'kysely';
import { FileMigrationProvider, Migrator } from 'kysely/migration';
import pg from 'pg';

import { createDatabase } from '#src/db/client';
import { GuardedPostgresDialect } from '#src/db/dialect';
import { SYSTEM_ID } from '#src/utils/constants';

import type { Database } from '#src/db/client';

const MIGRATION_FOLDER = join(import.meta.dirname, '../../src/db/migrations');

export interface TestDatabase {
  /** A client built like the app's, with the soft delete filter. */
  db: Database;
  /** A client with no plugins, for setting up and checking rows as they are stored. */
  raw: Kysely<unknown>;
  /** Where the database listens, as host:port. */
  address: string;
  /** Deletes every row the tests added, keeping the system user that the migrations insert. */
  reset(): Promise<void>;
  stop(): Promise<void>;
}

/**
 * Starts an in-memory Postgres (PGlite) with every migration applied, so tests run real SQL, triggers included.
 * The app reaches it through the pg driver, as it does a real server, so type parsing and errors behave the same.
 * @returns The test database.
 */
export async function startTestDatabase(): Promise<TestDatabase> {
  const lite = await PGlite.create();
  // Port 0 picks a free port, so test files can run in parallel
  const server = new PGLiteSocketServer({ db: lite, port: 0, maxConnections: 10 });
  await server.start();

  const pool = new pg.Pool({ connectionString: `postgresql://postgres@${server.getServerConn()}/postgres`, max: 5 });
  const raw = new Kysely<unknown>({ dialect: new PostgresDialect({ pool }) });

  const { error } = await new Migrator({
    db: raw,
    provider: new FileMigrationProvider({
      fs,
      path: { join },
      migrationFolder: MIGRATION_FOLDER,
      import: (path: string) => import(pathToFileURL(path).href)
    }),
    migrationTableSchema: 'app'
  }).migrateToLatest();
  if (error) throw error;

  return {
    address: server.getServerConn(),
    db: createDatabase(new GuardedPostgresDialect({ pool })),
    raw,
    reset: async () => {
      await sql`DELETE FROM app.submission`.execute(raw);
      await sql`DELETE FROM app."user" WHERE id <> ${SYSTEM_ID}`.execute(raw);
      await sql`DELETE FROM app.identity_provider`.execute(raw);
      await sql`TRUNCATE audit.logged_actions`.execute(raw);
    },
    stop: async () => {
      await raw.destroy();
      await server.stop();
      await lite.close();
    }
  };
}

/**
 * Starts a test database for the current test file, emptying it after each test.
 * @returns The test database, filled in once the file's `beforeAll` has run.
 */
export function useTestDatabase(): TestDatabase {
  const test = {} as TestDatabase;

  beforeAll(async () => {
    Object.assign(test, await startTestDatabase());
  }, 60_000);
  afterEach(() => test.reset());
  afterAll(() => test.stop());

  return test;
}
