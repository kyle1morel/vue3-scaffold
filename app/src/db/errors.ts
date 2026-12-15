import { NoResultError } from 'kysely';
import pg from 'pg';

import { Problem } from '#src/utils/index';

export class DatabaseProblem extends Problem {
  constructor(detail = 'Database operation failed') {
    super(500, {
      type: '/problems/database-error',
      title: 'Database Error',
      detail
    });
  }
}

export class DuplicateKeyProblem extends Problem {
  readonly fields: string[];

  constructor(fields?: string[]) {
    super(
      409,
      {
        type: '/problems/duplicate-key',
        title: 'Duplicate Key',
        detail: fields?.length
          ? `Unique constraint violation on field(s): ${fields.join(', ')}`
          : 'Duplicate value violates a unique constraint'
      },
      { fields }
    );
    this.fields = fields ?? [];
  }

  public isConstraint(...expected: string[]): boolean {
    return expected.every((f) => this.fields.includes(f));
  }
}

export class ForeignKeyProblem extends Problem {
  constructor(field?: string) {
    super(
      409,
      {
        type: '/problems/foreign-key',
        title: 'Foreign Key Constraint',
        detail: field ? `Foreign key constraint failed on '${field}'.` : 'Foreign key constraint failed.'
      },
      { field }
    );
  }
}

export class NotFoundProblem extends Problem {
  constructor(entity = 'Record') {
    super(404, {
      type: '/problems/not-found',
      title: `${entity} Not Found`,
      detail: `${entity} could not be found`
    });
  }
}

/**
 * Reads the columns from the detail of a Postgres constraint error, such as `Key (first_name)=(x) already exists.`
 * @param detail - The error's detail.
 * @returns The columns as field names, or an empty array if the detail names none.
 */
function constraintFields(detail = ''): string[] {
  const columns = /^Key \((.+?)\)=/.exec(detail)?.[1];
  return columns?.split(', ').map((column) => column.replace(/_(\w)/g, (_, char: string) => char.toUpperCase())) ?? [];
}

/**
 * Translates a database error into a Problem the API can return.
 * @param error - The error thrown by Kysely or the Postgres driver.
 * @returns A Problem for duplicate key, foreign key or not found errors, otherwise a generic database Problem.
 */
export function mapDatabaseError(error: unknown): Problem {
  if (error instanceof Problem) return error;

  if (error instanceof NoResultError) return new NotFoundProblem();
  if (!(error instanceof pg.DatabaseError)) return new DatabaseProblem('Unknown database error');

  /** @see https://www.postgresql.org/docs/current/errcodes-appendix.html */
  switch (error.code) {
    case '23505':
      return new DuplicateKeyProblem(constraintFields(error.detail));

    case '23001': // ON DELETE RESTRICT, since Postgres 18
    case '23503':
      return new ForeignKeyProblem(constraintFields(error.detail)[0]);

    default:
      return new DatabaseProblem(`Unhandled database error: ${error.code}`);
  }
}
