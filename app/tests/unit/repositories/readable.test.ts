import { useTestDatabase } from '#tests/helpers/testDatabase';
import { newSubmission, newUser } from '#tests/helpers/rows';
import { DatabaseProblem, NotFoundProblem } from '#src/db/errors';
import { SubmissionRepository, UserRepository, whereUnique } from '#src/repositories/index';

import type { Build, Row, UniqueWhere } from '#src/repositories/index';

const { mockLog } = vi.hoisted(() => ({ mockLog: { error: vi.fn() } }));

vi.mock('#src/utils/log', () => ({
  getLogger: () => mockLog
}));

const PRINCIPAL = 'principal-id';
const database = useTestDatabase();

const submissions = () => new SubmissionRepository(database.db, PRINCIPAL);
const users = () => new UserRepository(database.db, PRINCIPAL);

beforeEach(() => {
  vi.clearAllMocks();
});

describe('ReadableRepository', () => {
  describe('findMany', () => {
    it('returns every row with every column', async () => {
      const created = await submissions().create(newSubmission({ city: 'Victoria' }));

      expect(await submissions().findMany()).toEqual([created]);
    });

    it('applies the query the builder narrows', async () => {
      await submissions().create(newSubmission({ city: 'Victoria' }));
      const nanaimo = await submissions().create(newSubmission({ city: 'Nanaimo' }));

      const result = await submissions().findMany((query) => query.where('city', '=', 'Nanaimo'));

      expect(result).toEqual([nanaimo]);
    });

    it('returns what the builder selects', async () => {
      await submissions().create(newSubmission({ city: 'Victoria' }));

      const result = await submissions().findMany((query) => query.clearSelect().select('city'));

      expect(result).toEqual([{ city: 'Victoria' }]);
    });

    it('hides soft deleted rows unless asked for them', async () => {
      const live = await submissions().create(newSubmission());
      const deleted = await submissions().create(newSubmission());
      await submissions().delete({ id: deleted.id });

      expect(await submissions().findMany()).toEqual([live]);
      expect(await submissions().findMany(undefined, { includeDeleted: true })).toHaveLength(2);
    });

    it('reads date columns as the date, with no time or zone', async () => {
      await submissions().create(newSubmission({ startDate: '2026-01-02' }));

      const [row] = await submissions().findMany();

      expect(row?.startDate).toBe('2026-01-02');
    });
  });

  describe('count', () => {
    it('counts the rows the builder narrows to, as a number', async () => {
      await submissions().create(newSubmission({ city: 'Victoria' }));
      await submissions().create(newSubmission({ city: 'Victoria' }));
      await submissions().create(newSubmission({ city: 'Nanaimo' }));

      expect(await submissions().count()).toBe(3);
      expect(await submissions().count((query) => query.where('city', '=', 'Victoria'))).toBe(2);
    });

    it('ignores the order and selection of the builder', async () => {
      await submissions().create(newSubmission());

      const result = await submissions().count((query) => query.clearSelect().select('city').orderBy('city'));

      expect(result).toBe(1);
    });

    it.each<[string, Build<'submission', unknown>, number]>([
      ['a limit', (query) => query.limit(2), 2],
      ['an offset', (query) => query.offset(2), 4],
      ['a limit and an offset past the last row', (query) => query.limit(10).offset(20), 0],
      ['distinct values', (query) => query.clearSelect().select('city').distinct(), 2],
      ['groups', (query) => query.clearSelect().select('city').groupBy('city'), 2],
      ['no groups', (query) => query.clearSelect().select('city').where('city', '=', 'x').groupBy('city'), 0]
    ])('counts the rows the query returns with %s', async (_, build, expected) => {
      for (const city of ['Victoria', 'Victoria', 'Victoria', 'Victoria', 'Victoria', 'Nanaimo']) {
        await submissions().create(newSubmission({ city }));
      }

      expect(await submissions().count(build)).toBe(expected);
      expect(await submissions().findMany(build)).toHaveLength(expected);
    });

    it('leaves out soft deleted rows unless asked for them', async () => {
      await submissions().create(newSubmission());
      const deleted = await submissions().create(newSubmission());
      await submissions().delete({ id: deleted.id });

      expect(await submissions().count()).toBe(1);
      expect(await submissions().count(undefined, { includeDeleted: true })).toBe(2);
    });
  });

  describe('findFirst', () => {
    it('returns the first row in the builder order', async () => {
      await submissions().create(newSubmission({ firstName: 'Bea' }));
      const first = await submissions().create(newSubmission({ firstName: 'Ann' }));

      expect(await submissions().findFirst((query) => query.orderBy('firstName'))).toEqual(first);
    });

    it('returns null when no row matches', async () => {
      expect(await submissions().findFirst()).toBeNull();
    });
  });

  describe('findFirstOrThrow', () => {
    it('returns the first row', async () => {
      const created = await submissions().create(newSubmission());

      expect(await submissions().findFirstOrThrow()).toEqual(created);
    });

    it('throws a not found problem without logging when no row matches', async () => {
      const result = submissions().findFirstOrThrow();

      await expect(result).rejects.toBeInstanceOf(NotFoundProblem);
      await expect(result).rejects.toMatchObject({ status: 404 });
      expect(mockLog.error).toHaveBeenCalledTimes(0);
    });
  });

  describe('findUnique', () => {
    it('finds a row by its primary key', async () => {
      const created = await users().create(newUser());

      expect(await users().findUnique({ id: created.id })).toEqual(created);
    });

    it('finds a row by a unique constraint', async () => {
      const created = await users().create(newUser());

      expect(await users().findUnique({ sub: created.sub })).toEqual(created);
    });

    it('returns null when no row has the key', async () => {
      expect(await users().findUnique({ sub: 'missing' })).toBeNull();
    });

    it('hides a soft deleted row unless asked for it', async () => {
      const { id } = await submissions().create(newSubmission());
      await submissions().delete({ id });

      expect(await submissions().findUnique({ id })).toBeNull();
      expect(await submissions().findUnique({ id }, { includeDeleted: true })).toMatchObject({ id });
    });

    it('refuses a key with a missing column, which would match other rows', async () => {
      await users().create(newUser());

      await expect(users().findUnique({ id: undefined as unknown as string })).rejects.toBeInstanceOf(DatabaseProblem);
      expect(mockLog.error).toHaveBeenCalledTimes(1);
      expect(mockLog.error).toHaveBeenCalledWith(new TypeError('Incomplete unique key'));
    });
  });

  describe('findUniqueOrThrow', () => {
    it('returns the row with the key', async () => {
      const created = await users().create(newUser());

      expect(await users().findUniqueOrThrow({ id: created.id })).toEqual(created);
    });

    it('throws a not found problem when no row has the key', async () => {
      await expect(users().findUniqueOrThrow({ sub: 'missing' })).rejects.toBeInstanceOf(NotFoundProblem);
    });
  });

  describe('errors', () => {
    it('turns a database error into a database problem and logs the original', async () => {
      const result = submissions().findUnique({ id: 'not-a-uuid' });

      await expect(result).rejects.toBeInstanceOf(DatabaseProblem);
      await expect(result).rejects.toMatchObject({ status: 500, detail: 'Unhandled database error: 22P02' });
      expect(mockLog.error).toHaveBeenCalledTimes(1);
      expect(mockLog.error).toHaveBeenCalledWith(expect.objectContaining({ code: '22P02' }));
    });
  });
});

describe('UniqueWhere', () => {
  it('accepts the columns of one key', () => {
    expectTypeOf<{ id: string }>().toExtend<UniqueWhere<'user'>>();
    expectTypeOf<{ sub: string }>().toExtend<UniqueWhere<'user'>>();
  });

  it('refuses the columns of two keys, any other column and whole rows', () => {
    expectTypeOf<{ id: string; sub: string }>().not.toExtend<UniqueWhere<'user'>>();
    expectTypeOf<{ sub: string; email: string }>().not.toExtend<UniqueWhere<'user'>>();
    expectTypeOf<Row<'user'>>().not.toExtend<UniqueWhere<'user'>>();
    expectTypeOf<Row<'submission'>>().not.toExtend<UniqueWhere<'submission'>>();
  });
});

describe('whereUnique', () => {
  const query = { where: vi.fn() };

  beforeEach(() => {
    query.where.mockReturnValue(query);
  });

  it('narrows by every column of the key', () => {
    whereUnique(query, { a: 1, b: 2 });

    expect(query.where).toHaveBeenCalledTimes(2);
    expect(query.where).toHaveBeenCalledWith('a', '=', 1);
    expect(query.where).toHaveBeenCalledWith('b', '=', 2);
  });

  it.each([{}, { a: 1, b: undefined }])('throws for the incomplete key %o', (key) => {
    expect(() => whereUnique(query, key)).toThrow(new TypeError('Incomplete unique key'));
  });
});
