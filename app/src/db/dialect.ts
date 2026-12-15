import { PostgresDialect, PostgresDriver } from 'kysely';

import type { DatabaseConnection, Driver, PostgresDialectConfig } from 'kysely';

/**
 * Refuses queries on a connection from the moment its transaction starts to roll back.
 *
 * Kysely refuses them only once the rollback has finished. Until then, a query from work that is still going, such as
 * after a timeout, would wait behind the rollback, then run outside the transaction and be saved.
 */
class GuardedPostgresDriver extends PostgresDriver {
  override async acquireConnection(...args: Parameters<PostgresDriver['acquireConnection']>) {
    const connection = await super.acquireConnection(...args);
    // Lifted here rather than after the rollback, as Kysely has by now marked that transaction as rolled back
    Reflect.deleteProperty(connection, 'executeQuery');
    Reflect.deleteProperty(connection, 'streamQuery');
    return connection;
  }

  override async rollbackTransaction(connection: DatabaseConnection): Promise<void> {
    // Sends the rollback before returning, so the guard doesn't refuse the rollback itself
    const rollback = super.rollbackTransaction(connection);

    const refuse = () => {
      throw new Error('The transaction is rolling back');
    };
    connection.executeQuery = async () => refuse();
    connection.streamQuery = refuse;

    await rollback;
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
