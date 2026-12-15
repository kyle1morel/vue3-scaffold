import { Kysely, PostgresDriver, sql } from 'kysely';
import pg from 'pg';

import { useTestDatabase } from '#tests/helpers/testDatabase';
import { GuardedPostgresDialect } from '#src/db/dialect';

import type { LogEvent } from 'kysely';

const database = useTestDatabase();

const ping = (client: Kysely<unknown>) => sql`SELECT 1`.execute(client);

describe('GuardedPostgresDialect', () => {
  const error = new Error('fails');
  const log = vi.fn<(event: LogEvent) => void>();
  let db: Kysely<unknown>;

  beforeEach(() => {
    log.mockClear();
    // One connection, so every query reuses the one that rolled back
    const pool = new pg.Pool({ connectionString: `postgresql://postgres@${database.address}/postgres`, max: 1 });
    db = new Kysely<unknown>({ dialect: new GuardedPostgresDialect({ pool }), log });
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await db.destroy();
  });

  const failTransaction = (client: Kysely<unknown>) =>
    expect(client.transaction().execute(async () => Promise.reject(error))).rejects.toBe(error);

  const logged = (level: LogEvent['level']) =>
    log.mock.calls.filter(([event]) => event.level === level).map(([event]) => event.query.sql);

  it('logs every query when a connection is reused', async () => {
    await ping(db);
    await ping(db);
    await expect(sql`SELECT missing`.execute(db)).rejects.toThrow('missing');

    expect(logged('query')).toEqual(['SELECT 1', 'SELECT 1']);
    expect(logged('error')).toEqual(['SELECT missing']);
  });

  it('logs a rollback and the queries after it', async () => {
    await failTransaction(db);
    await ping(db);

    expect(logged('query')).toEqual(['begin', 'rollback', 'SELECT 1']);
  });

  it('lets a connection block go on after a transaction in it fails', async () => {
    await db.connection().execute(async (connection) => {
      await failTransaction(connection);

      await expect(ping(connection)).resolves.toMatchObject({ rows: [expect.anything()] });
      await expect(connection.transaction().execute(ping)).resolves.toMatchObject({ rows: [expect.anything()] });
    });
  });

  it('refuses queries after a rollback that failed, until the connection is used again', async () => {
    const rollbackError = new Error('rollback fails');
    vi.spyOn(PostgresDriver.prototype, 'rollbackTransaction').mockRejectedValueOnce(rollbackError);

    await db.connection().execute(async (connection) => {
      await expect(connection.transaction().execute(async () => Promise.reject(error))).rejects.toBe(rollbackError);
      await expect(ping(connection)).rejects.toThrow('The transaction is rolling back');
    });

    await expect(ping(db)).resolves.toMatchObject({ rows: [expect.anything()] });
  });
});
