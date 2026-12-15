import { sql } from 'kysely';

import { db } from '#src/db/database';
import { finishWithin, startWithin } from '#src/db/utils/deadlines';
import { IdentityProviderRepository, SubmissionRepository, UserRepository } from '#src/repositories/index';
import { requestContext } from '#src/types/context';
import { SYSTEM_ID } from '#src/utils/constants';

import type { IsolationLevel } from 'kysely';
import type { Database, TableName, TransactionClient } from '#src/db/client';
import type { ReadableRepository, WritableRepository } from '#src/repositories/index';

/**
 * Collection of repositories available within a unit-of-work scope.
 *
 * All repositories share the same Kysely transaction, ensuring
 * that database operations participate in the same transaction boundary.
 */
export interface Repositories {
  identityProvider: IdentityProviderRepository;
  submission: SubmissionRepository;
  user: UserRepository;
}

type WriteMethod = Exclude<keyof WritableRepository<TableName>, keyof ReadableRepository<TableName>>;

/**
 * The repositories with their write methods removed, as supplied by `read`.
 */
export type ReadOnlyRepositories = { [K in keyof Repositories]: Omit<Repositories[K], WriteMethod> };

/**
 * Provides lazily instantiated repository instances for a unit-of-work scope.
 *
 * Repository instances are created on first access and cached for the
 * lifetime of the provider. All repositories share the same client and
 * principal context.
 */
class RepositoryProvider implements Repositories {
  private readonly db: Database;
  private readonly principal: string;

  private readonly repositories = new Map<string, object>();

  /**
   * @param db - The transaction, or the base client when there is no transaction.
   * @param principal - The principal stamped on writes.
   */
  constructor(db: Database, principal: string) {
    this.db = db;
    this.principal = principal;
  }

  //--------------------------------------------------------------------------
  // Repositories
  //--------------------------------------------------------------------------

  get identityProvider(): IdentityProviderRepository {
    return this.getOrCreate('identityProvider', () => new IdentityProviderRepository(this.db, this.principal));
  }

  get submission(): SubmissionRepository {
    return this.getOrCreate('submission', () => new SubmissionRepository(this.db, this.principal));
  }

  get user(): UserRepository {
    return this.getOrCreate('user', () => new UserRepository(this.db, this.principal));
  }

  //--------------------------------------------------------------------------
  // Internal Helpers
  //--------------------------------------------------------------------------

  /**
   * Returns a cached repository instance or creates one if it does not exist.
   * @param key - Unique repository cache key.
   * @param factory - Repository factory function.
   * @returns A repository object.
   */
  private getOrCreate<T extends object>(key: string, factory: () => T): T {
    let repo = this.repositories.get(key);

    if (!repo) {
      repo = factory();
      this.repositories.set(key, repo);
    }

    return repo as T;
  }
}

/**
 * Transaction execution options.
 */
interface TxOpts {
  isolationLevel?: IsolationLevel;
  /** Milliseconds to wait for a connection before giving up. */
  maxWait?: number;
  /** Milliseconds the transaction may run before it is rolled back. */
  timeout?: number;
}

/**
 * Implements the Unit of Work pattern for transactional database operations.
 *
 * Creates a transaction boundary, instantiates repositories bound to that
 * transaction, and provides them to the supplied callback. Any repository
 * operations executed through the callback participate in the same atomic
 * transaction.
 */
export class UnitOfWork {
  private readonly db: Database;

  constructor(db: Database) {
    this.db = db;
  }

  /**
   * Executes a function within a database transaction.
   *
   * A RepositoryProvider is created for the transaction and supplied to the
   * callback. All repositories resolved from the provider share the same
   * transaction context.
   * @typeParam T - Result type returned by the callback.
   * @param fn - Transactional work to execute.
   * @param opts - Transaction configuration options.
   * @param principal - Optional override of the principal of the unit of work.
   * @returns Result returned by the callback.
   */
  async execute<T>(
    fn: (repos: RepositoryProvider, tx: TransactionClient) => Promise<T>,
    opts: TxOpts = {},
    principal?: string
  ): Promise<T> {
    return this.transaction((tx, txPrincipal) => fn(new RepositoryProvider(tx, txPrincipal), tx), opts, principal);
  }

  /**
   * Executes read-only work without a transaction.
   *
   * Each query takes a pooled connection only while it runs, so there is no
   * BEGIN/COMMIT round trip and no connection held for the whole callback.
   * Queries do not share a snapshot: use `execute` with a stricter isolation
   * level when the reads must be consistent with each other.
   * @typeParam T - Result type returned by the callback.
   * @param fn - Read-only work to execute.
   * @returns Result returned by the callback.
   */
  async read<T>(fn: (repos: ReadOnlyRepositories) => Promise<T>): Promise<T> {
    // Reads never stamp the principal; it is resolved only because repositories take one.
    const principal = requestContext.getStore()?.principal ?? SYSTEM_ID;

    return fn(new RepositoryProvider(this.db, principal));
  }

  /**
   * Executes a function within a Kysely transaction and exposes the raw transaction client.
   *
   * This is an escape hatch from the Unit of Work abstraction. Unlike `execute`,
   * this method does NOT provide repositories and instead exposes the underlying
   * Kysely transaction directly.
   *
   * IMPORTANT:
   * This method should be avoided when possible.
   * Prefer `execute()` with RepositoryProvider to ensure:
   * - consistent data access patterns
   * - reduced coupling to Kysely
   * - better testability and maintainability
   *
   * Use this only when:
   * - repository abstractions are insufficient or overly restrictive
   * - performing bulk operations or raw queries (``sql`...` ``)
   * - leveraging Kysely features not exposed via repositories
   *
   * The raw client does not stamp audit fields. Writes must set `createdBy`/`updatedBy`
   * to the supplied principal themselves, or audit rows credit whoever last updated the row.
   * @typeParam T - Result type returned by the callback.
   * @param fn - Transactional work receiving the Kysely transaction and the principal.
   * @param opts - Transaction configuration options.
   * @param principal - Optional override of the principal of the unit of work.
   * @returns Result returned by the callback.
   */
  async executeRaw<T>(
    fn: (tx: TransactionClient, principal: string) => Promise<T>,
    opts: TxOpts = {},
    principal?: string
  ): Promise<T> {
    return this.transaction(fn, opts, principal);
  }

  private async transaction<T>(
    fn: (tx: TransactionClient, principal: string) => Promise<T>,
    opts: TxOpts,
    principal?: string
  ): Promise<T> {
    const { isolationLevel = 'read committed', maxWait = 2000, timeout = 10000 } = opts;
    const txPrincipal = principal ?? requestContext.getStore()?.principal ?? SYSTEM_ID;

    return startWithin(maxWait, (started) =>
      this.db
        .transaction()
        .setIsolationLevel(isolationLevel)
        .execute(async (tx) => {
          started();
          // Both are local to the transaction, so they can't leak to the next user of the pooled connection.
          // The audit trigger credits deletes to the principal, as a deleted row can't carry who deleted it.
          // A rollback waits for the query that is running. The statement timeout limits that wait, but Postgres times
          // each statement from its own start, so it can still be almost as long as the timeout again.
          await sql`
            SELECT set_config('audit.principal', ${txPrincipal}, true),
              set_config('statement_timeout', ${String(timeout)}, true)`.execute(tx);
          return finishWithin(timeout, fn(tx, txPrincipal));
        })
    );
  }
}

export const unitOfWork = new UnitOfWork(db);
