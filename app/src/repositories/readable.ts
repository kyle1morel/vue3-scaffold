import { includeDeleted } from '#src/db/client';
import { mapDatabaseError, NotFoundProblem } from '#src/db/errors';
import { getLogger } from '#src/utils/log';

import type { Selectable, SelectQueryBuilder } from 'kysely';
import type { Database, TableName } from '#src/db/client';
import type { DB, UniqueKeys } from '#src/db/generated/db';

const log = getLogger(import.meta.filename);

/** A table's row with every column. */
export type Row<T extends TableName> = Selectable<DB[T]>;

// Distributes over the keys, allowing the columns of one and no others
type OnlyKey<T extends TableName, K> = K extends unknown
  ? K & Partial<Record<Exclude<keyof Row<T>, keyof K>, never>>
  : never;

/**
 * The columns of a table's primary key, or of one of its unique constraints. Without other columns, even from a
 * variable, as Postgres refuses an ON CONFLICT whose columns aren't exactly those of one constraint.
 */
export type UniqueWhere<T extends TableName> = OnlyKey<T, UniqueKeys[T]>;

/** A query for every column of a table, to narrow with `where`, `orderBy`, `limit` and so on. */
export type RowQuery<T extends TableName> = SelectQueryBuilder<DB, T, Row<T>>;

/** Narrows a query, or adds to what it selects, such as related rows with `jsonArrayFrom`. */
export type Build<T extends TableName, O> = (query: RowQuery<T>) => SelectQueryBuilder<DB, T, O>;

export interface ReadOptions {
  includeDeleted?: boolean;
}

/**
 * Untyped view of the query builders. Kysely can't resolve columns while the table is still a type parameter, so the
 * base repositories call this view and type their own arguments and results instead.
 */
export interface UntypedQuery {
  as(alias: string): unknown;
  clearOrderBy(): UntypedQuery;
  execute(): Promise<unknown[]>;
  executeTakeFirst(): Promise<unknown>;
  limit(limit: number): UntypedQuery;
  select(build: (eb: { fn: { countAll(): { as(alias: string): unknown } } }) => unknown): UntypedQuery;
  selectAll(): UntypedQuery;
  where(column: string, operator: '=', value: unknown): UntypedQuery;
}

/**
 * Narrows a query to the row that a unique key identifies.
 * @typeParam Q - The query type.
 * @param query - The query.
 * @param where - The unique key.
 * @returns The narrowed query.
 * @throws {@link TypeError} If a column of the key is missing, as the query would then reach other rows.
 */
export function whereUnique<Q extends { where(column: string, operator: '=', value: unknown): Q }>(
  query: Q,
  where: object
): Q {
  const key = Object.entries(where);
  if (key.length === 0 || key.some(([, value]) => value === undefined)) throw new TypeError('Incomplete unique key');

  return key.reduce((narrowed, [column, value]) => narrowed.where(column, '=', value), query);
}

export abstract class ReadableRepository<T extends TableName> {
  protected readonly db: Database;
  protected readonly table: T;

  protected constructor(db: Database, table: T) {
    this.db = db;
    this.table = table;
  }

  //-------------------------
  // Query Helpers
  //-------------------------

  private select(from: unknown, options?: ReadOptions): UntypedQuery {
    // The filterDeleted plugin hides soft deleted rows, so seeing them takes a client without it.
    const db = options?.includeDeleted === true ? includeDeleted(this.db) : this.db;
    return db.selectFrom(from as TableName) as unknown as UntypedQuery;
  }

  private rows(options?: ReadOptions): UntypedQuery {
    return this.select(this.table, options).selectAll();
  }

  private build<O>(build: Build<T, O> | undefined, options?: ReadOptions): UntypedQuery {
    const rows = this.rows(options);
    return build ? (build(rows as unknown as RowQuery<T>) as unknown as UntypedQuery) : rows;
  }

  /**
   * Runs a query, translating any error it throws into a Problem.
   * @param fn - The query to run.
   * @returns The query's result.
   * @throws {@link Problem} The translated error.
   */
  protected async execute<R>(fn: () => Promise<R>): Promise<R> {
    try {
      return await fn();
    } catch (e) {
      const problem = mapDatabaseError(e);
      // The Problem replaces the driver's message and stack, so keep the original where a 5xx needs debugging.
      if (problem.status >= 500) log.error(e);
      throw problem;
    }
  }

  //-------------------------
  // Reads
  //-------------------------

  /**
   * Counts the rows that a query returns, after any limit, offset, grouping or distinct.
   * @typeParam O - The type of the rows the query returns.
   * @param build - Narrows the query.
   * @param options - Whether to count soft deleted rows too.
   * @returns The number of rows.
   */
  public async count<O>(build?: Build<T, O>, options?: ReadOptions): Promise<number> {
    const result = await this.execute(() =>
      // Counts a subquery, as a limit or grouping beside count(*) would apply to the count instead of the rows
      this.select(this.build(build, options).clearOrderBy().as('rows'), options)
        .select((eb) => eb.fn.countAll().as('total'))
        .executeTakeFirst()
    );

    // Postgres counts in bigint, which the driver returns as a string.
    return Number((result as { total: string }).total);
  }

  public async findMany<O = Row<T>>(build?: Build<T, O>, options?: ReadOptions): Promise<O[]> {
    return this.execute(() => this.build(build, options).execute() as Promise<O[]>);
  }

  public async findFirst<O = Row<T>>(build?: Build<T, O>, options?: ReadOptions): Promise<O | null> {
    const row = await this.execute(() => this.build(build, options).limit(1).executeTakeFirst());

    return (row as O | undefined) ?? null;
  }

  public async findFirstOrThrow<O = Row<T>>(build?: Build<T, O>, options?: ReadOptions): Promise<O> {
    const row = await this.findFirst(build, options);

    if (!row) {
      throw new NotFoundProblem();
    }

    return row;
  }

  public async findUnique(where: UniqueWhere<T>, options?: ReadOptions): Promise<Row<T> | null> {
    const row = await this.execute(() => whereUnique(this.rows(options), where).executeTakeFirst());

    return (row as Row<T> | undefined) ?? null;
  }

  public async findUniqueOrThrow(where: UniqueWhere<T>, options?: ReadOptions): Promise<Row<T>> {
    const entity = await this.findUnique(where, options);

    if (!entity) {
      throw new NotFoundProblem();
    }

    return entity;
  }
}
