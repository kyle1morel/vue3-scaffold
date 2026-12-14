import { NoResultError } from 'kysely';
import pg from 'pg';

import {
  DatabaseProblem,
  DuplicateKeyProblem,
  ForeignKeyProblem,
  mapDatabaseError,
  NotFoundProblem
} from '#src/db/errors';
import { Problem } from '#src/utils/index';

const postgresError = (code: string, detail?: string) => {
  const error = new pg.DatabaseError('failed', 0, 'error');
  error.code = code;
  error.detail = detail;
  return error;
};

describe('mapDatabaseError', () => {
  it('returns a problem as it is', () => {
    const problem = new Problem(418, { detail: 'teapot' });

    expect(mapDatabaseError(problem)).toBe(problem);
  });

  it('turns a missing row into a not found problem', () => {
    const error = new NoResultError({} as never);

    expect(mapDatabaseError(error)).toBeInstanceOf(NotFoundProblem);
  });

  it('turns a unique violation into a duplicate key problem naming the fields', () => {
    const problem = mapDatabaseError(postgresError('23505', 'Key (first_name, sub)=(a, b) already exists.'));

    expect(problem).toBeInstanceOf(DuplicateKeyProblem);
    expect(problem).toMatchObject({ status: 409, fields: ['firstName', 'sub'] });
    expect((problem as DuplicateKeyProblem).isConstraint('sub')).toBe(true);
  });

  it('turns a unique violation without a detail into a duplicate key problem with no fields', () => {
    expect(mapDatabaseError(postgresError('23505'))).toMatchObject({ status: 409, fields: [] });
  });

  it.each(['23503', '23001'])('turns the foreign key violation %s into a foreign key problem', (code) => {
    const problem = mapDatabaseError(postgresError(code, 'Key (idp)=(x) is not present in table "identity_provider".'));

    expect(problem).toBeInstanceOf(ForeignKeyProblem);
    expect(problem).toMatchObject({ status: 409, field: 'idp' });
  });

  it('turns any other Postgres error into a database problem with its code', () => {
    const problem = mapDatabaseError(postgresError('22P02'));

    expect(problem).toBeInstanceOf(DatabaseProblem);
    expect(problem).toMatchObject({ status: 500, detail: 'Unhandled database error: 22P02' });
  });

  it('turns an error that is not from Postgres into a database problem', () => {
    expect(mapDatabaseError(new Error('Connection lost'))).toMatchObject({
      status: 500,
      detail: 'Unknown database error'
    });
  });
});
