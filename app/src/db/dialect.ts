import { PostgresDialect, PostgresDriver } from 'kysely';

import type { DatabaseConnection, Driver, PostgresDialectConfig } from 'kysely';

type QueryMethods = Pick<DatabaseConnection, 'executeQuery' | 'streamQuery'>;

/**
 * Refuses queries on a connection while its transaction rolls back.
 *
 * Kysely refuses them only once the rollback has finished. Until then, a query from work that is still going, such as
 * after a timeout, would wait behind the rollback, then run outside the transaction and be saved.
 */
class GuardedPostgresDriver extends PostgresDriver {
  // The methods to put back, as Kysely replaces a connection's own to add logging
  private readonly guarded = new WeakMap<DatabaseConnection, QueryMethods>();

  override async acquireConnection(...args: Parameters<PostgresDriver['acquireConnection']>) {
    const connection = await super.acquireConnection(...args);
    this.lift(connection);
    return connection;
  }

  override async rollbackTransaction(connection: DatabaseConnection): Promise<void> {
    // Sends the rollback before returning, so the guard doesn't refuse the rollback itself
    const rollback = super.rollbackTransaction(connection);
    this.guard(connection);

    // If this throws, Kysely never refuses the transaction's queries, so the guard stays until the next use
    await rollback;
    // Not left until then otherwise, as a db.connection() block goes on using the connection
    this.lift(connection);
  }

  private guard(connection: DatabaseConnection): void {
    const { executeQuery, streamQuery } = connection;
    this.guarded.set(connection, { executeQuery, streamQuery });

    const refuse = () => {
      throw new Error('The transaction is rolling back');
    };
    connection.executeQuery = async () => refuse();
    connection.streamQuery = refuse;
  }

  private lift(connection: DatabaseConnection): void {
    Object.assign(connection, this.guarded.get(connection));
    this.guarded.delete(connection);
  }
}

/** The Postgres dialect, with transactions that can't save anything once they start to roll back. */
export class GuardedPostgresDialect extends PostgresDialect {
  private readonly config: PostgresDialectConfig;

  constructor(config: PostgresDialectConfig) {
    super(config);
    this.config = config;
  }

  override createDriver(): Driver {
    return new GuardedPostgresDriver(this.config);
  }
}
