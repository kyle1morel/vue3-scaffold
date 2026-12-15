import { ReadableRepository, whereUnique } from './readable.ts';
import { includeDeleted } from '#src/db/database';
import { DuplicateKeyProblem, NotFoundProblem } from '#src/db/errors';
import { isSoftDeleteTable } from '#src/db/softDelete';

import type { Expression, ExpressionBuilder, Insertable, SqlBool, Updateable } from 'kysely';
import type { Database, TableName } from '#src/db/database';
import type { DB } from '#src/db/generated/db';
import type { Row, UniqueWhere } from './readable.ts';

export interface AuditFields {
  createdAt?: Date;
  createdBy?: string;
  updatedAt?: Date;
  updatedBy?: string;
}

export interface SoftDeleteFields {
  deletedAt?: Date | null;
  deletedBy?: string | null;
}

export type CreateData<T extends TableName> = Insertable<DB[T]>;
export type UpdateData<T extends TableName> = Updateable<DB[T]>;
export type Where<T extends TableName> = (eb: ExpressionBuilder<DB, T>) => Expression<SqlBool>;

/**
 * Untyped view of the write builders, for the same reason as {@link UntypedQuery}.
 */
interface UntypedWrite {
  executeTakeFirst(): Promise<unknown>;
  returningAll(): UntypedWrite;
  where(column: string, operator: '=', value: unknown): UntypedWrite;
  where(build: unknown): UntypedWrite;
}

interface UntypedDatabase {
  deleteFrom(table: string): UntypedWrite;
  insertInto(table: string): {
    values(row: object): UntypedWrite & {
      onConflict(build: (conflict: { columns(names: string[]): { doNothing(): unknown } }) => unknown): UntypedWrite;
    };
  };
  updateTable(table: string): { set(data: object): UntypedWrite };
}

export abstract class WritableRepository<T extends TableName> extends ReadableRepository<T> {
  protected principal: string;
  protected readonly softDeleteEnabled: boolean;

  protected constructor(db: Database, table: T, principal: string) {
    super(db, table);
    this.principal = principal;
    this.softDeleteEnabled = isSoftDeleteTable(table);
  }

  //-------------------------
  // Audit
  //-------------------------

  protected withCreateAudit<D extends object>(data: D): D & AuditFields {
    return { ...data, createdAt: new Date(), createdBy: this.principal };
  }

  protected withUpdateAudit<D extends object>(data: D): D & AuditFields {
    return { ...data, updatedAt: new Date(), updatedBy: this.principal };
  }

  protected withSoftDelete(): SoftDeleteFields {
    return { deletedAt: new Date(), deletedBy: this.principal };
  }

  //-------------------------
  // Helpers
  //-------------------------

  private insertRow(data: CreateData<T>) {
    return (this.db as unknown as UntypedDatabase).insertInto(this.table).values(this.withCreateAudit(data));
  }

  private updateRows(data: object): UntypedWrite {
    return (this.db as unknown as UntypedDatabase).updateTable(this.table).set(this.withUpdateAudit(data));
  }

  // A hard delete also reaches rows that are already soft deleted
  private deleteRows(hard = false): UntypedWrite {
    return this.softDeleteEnabled && !hard
      ? this.updateRows(this.withSoftDelete())
      : (includeDeleted(this.db) as unknown as UntypedDatabase).deleteFrom(this.table);
  }

  private async one(query: UntypedWrite): Promise<Row<T>> {
    const row = await this.execute(() => query.returningAll().executeTakeFirst());
    if (!row) throw new NotFoundProblem();
    return row as Row<T>;
  }

  /**
   * Gets the existing row, or inserts it. ON CONFLICT DO NOTHING keeps a concurrent insert of the same key from
   * aborting the transaction. DO UPDATE would always write to an existing row, adding a false audit entry.
   * @param where - The unique key.
   * @param create - The row to insert.
   * @param existing - Reads or updates the existing row, returning nothing if there is none.
   * @returns The existing or inserted row.
   * @throws {@link DuplicateKeyProblem} If a soft deleted row holds the key, as `existing` can't see it.
   */
  private async getOrInsert(
    where: UniqueWhere<T>,
    create: CreateData<T>,
    existing: () => Promise<unknown>
  ): Promise<Row<T>> {
    const key = Object.keys(where);
    const insert = () =>
      this.insertRow(create)
        .onConflict((conflict) => conflict.columns(key).doNothing())
        .returningAll()
        .executeTakeFirst();

    return this.execute(async () => {
      const row = (await existing()) ?? (await insert()) ?? (await existing());
      if (!row) throw new DuplicateKeyProblem(key);
      return row as Row<T>;
    });
  }

  //-------------------------
  // CRUD
  //-------------------------

  public async create(data: CreateData<T>): Promise<Row<T>> {
    return this.one(this.insertRow(data));
  }

  public async createIfNotExists(where: UniqueWhere<T>, create: CreateData<T>): Promise<Row<T>> {
    return this.getOrInsert(where, create, () => this.findUnique(where));
  }

  public async update(where: UniqueWhere<T>, data: UpdateData<T>): Promise<Row<T>> {
    return this.one(whereUnique(this.updateRows(data), where));
  }

  public async upsert(where: UniqueWhere<T>, create: CreateData<T>, update: UpdateData<T>): Promise<Row<T>> {
    return this.getOrInsert(where, create, () =>
      whereUnique(this.updateRows(update), where).returningAll().executeTakeFirst()
    );
  }

  public async delete(where: UniqueWhere<T>, options?: { hard?: boolean }): Promise<Row<T>> {
    return this.one(whereUnique(this.deleteRows(options?.hard), where));
  }

  public async deleteMany(where: Where<T>, options?: { hard?: boolean }): Promise<{ count: number }> {
    const result = await this.execute(() => this.deleteRows(options?.hard).where(where).executeTakeFirst());

    const { numDeletedRows, numUpdatedRows } = result as { numDeletedRows?: bigint; numUpdatedRows?: bigint };
    return { count: Number(numDeletedRows ?? numUpdatedRows) };
  }
}
