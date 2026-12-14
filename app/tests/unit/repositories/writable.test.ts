import { sql } from 'kysely';

import { useTestDatabase } from '#tests/helpers/testDatabase';
import { newSubmission, newUser } from '#tests/helpers/rows';
import { DuplicateKeyProblem, ForeignKeyProblem, NotFoundProblem } from '#src/db/errors';
import { IdentityProviderRepository, SubmissionRepository, UserRepository } from '#src/repositories/index';

const { mockLog } = vi.hoisted(() => ({ mockLog: { error: vi.fn() } }));

vi.mock('#src/utils/log', () => ({
  getLogger: () => mockLog
}));

const PRINCIPAL = 'principal-id';
const database = useTestDatabase();

const identityProviders = () => new IdentityProviderRepository(database.db, PRINCIPAL);
const submissions = () => new SubmissionRepository(database.db, PRINCIPAL);
const users = () => new UserRepository(database.db, PRINCIPAL);

// Reads a submission as stored, soft deleted or not
const storedSubmission = async (id: string) =>
  (
    await sql<{ deleted_at: Date | null; deleted_by: string | null }>`
    SELECT deleted_at, deleted_by FROM app.submission WHERE id = ${id}`.execute(database.raw)
  ).rows[0];

const auditedActions = async () =>
  (await sql<{ action: string }>`SELECT action FROM audit.logged_actions ORDER BY id`.execute(database.raw)).rows.map(
    (row) => row.action
  );

beforeEach(() => {
  vi.clearAllMocks();
});

describe('WritableRepository', () => {
  describe('create', () => {
    it('inserts the row with the principal and returns it', async () => {
      const data = newSubmission({ city: 'Victoria' });

      const result = await submissions().create(data);

      expect(result).toEqual(
        expect.objectContaining({ ...data, createdBy: PRINCIPAL, createdAt: expect.any(Date), updatedAt: null })
      );
      expect(await submissions().findUnique({ id: data.id })).toEqual(result);
    });

    it('throws a duplicate key problem naming the fields, without logging it', async () => {
      const { sub } = await users().create(newUser());

      const result = users().create(newUser({ sub }));

      await expect(result).rejects.toBeInstanceOf(DuplicateKeyProblem);
      await expect(result).rejects.toMatchObject({ status: 409, fields: ['sub'] });
      expect(mockLog.error).toHaveBeenCalledTimes(0);
    });

    it('throws a foreign key problem when a referenced row is missing', async () => {
      const result = users().create(newUser({ idp: 'missing' }));

      await expect(result).rejects.toBeInstanceOf(ForeignKeyProblem);
      await expect(result).rejects.toMatchObject({ status: 409, field: 'idp' });
    });
  });

  describe('createIfNotExists', () => {
    it('inserts the row when no row has the key', async () => {
      const data = newUser();

      const result = await users().createIfNotExists({ sub: data.sub }, data);

      expect(result).toEqual(expect.objectContaining({ ...data, createdBy: PRINCIPAL }));
    });

    it('returns the existing row without writing to it', async () => {
      const existing = await users().create(newUser());

      const result = await users().createIfNotExists({ sub: existing.sub }, newUser({ sub: existing.sub }));

      expect(result).toEqual(existing);
      // The audit trigger records updates, so an update would add a row
      expect(await auditedActions()).toEqual([]);
    });

    it('throws a duplicate key problem when a soft deleted row holds the key', async () => {
      const { id } = await submissions().create(newSubmission());
      await submissions().delete({ id });

      const result = submissions().createIfNotExists({ id }, newSubmission({ id }));

      await expect(result).rejects.toBeInstanceOf(DuplicateKeyProblem);
      await expect(result).rejects.toMatchObject({ fields: ['id'] });
    });
  });

  describe('update', () => {
    it('updates the row with the principal and returns it', async () => {
      const { id } = await submissions().create(newSubmission());

      const result = await submissions().update({ id }, { city: 'Nanaimo' });

      expect(result).toEqual(
        expect.objectContaining({ id, city: 'Nanaimo', updatedBy: PRINCIPAL, updatedAt: expect.any(Date) })
      );
    });

    it('throws a not found problem when no row has the key', async () => {
      await expect(users().update({ sub: 'missing' }, { email: 'x' })).rejects.toBeInstanceOf(NotFoundProblem);
    });

    it('leaves a soft deleted row alone', async () => {
      const { id } = await submissions().create(newSubmission());
      await submissions().delete({ id });

      await expect(submissions().update({ id }, { city: 'Nanaimo' })).rejects.toBeInstanceOf(NotFoundProblem);
    });

    it('throws a duplicate key problem when the change clashes with another row', async () => {
      const { sub } = await users().create(newUser());
      const { id } = await users().create(newUser());

      await expect(users().update({ id }, { sub })).rejects.toMatchObject({ status: 409, fields: ['sub'] });
    });
  });

  describe('upsert', () => {
    it('inserts the row when no row has the key', async () => {
      const data = newUser();

      const result = await users().upsert({ sub: data.sub }, data, { email: 'new@example.com' });

      expect(result).toEqual(expect.objectContaining({ ...data, createdBy: PRINCIPAL, updatedBy: null }));
    });

    it('updates the existing row', async () => {
      const existing = await users().create(newUser());

      const result = await users().upsert({ sub: existing.sub }, newUser({ sub: existing.sub }), {
        email: 'new@example.com'
      });

      expect(result).toEqual(
        expect.objectContaining({ id: existing.id, email: 'new@example.com', updatedBy: PRINCIPAL })
      );
    });
  });

  describe('delete', () => {
    it('soft deletes a row of a soft deleted table, with the principal', async () => {
      const { id } = await submissions().create(newSubmission());

      const result = await submissions().delete({ id });

      expect(result).toEqual(expect.objectContaining({ id, deletedBy: PRINCIPAL, deletedAt: expect.any(Date) }));
      expect(await storedSubmission(id)).toEqual({ deleted_at: expect.any(Date), deleted_by: PRINCIPAL });
      expect(await submissions().findUnique({ id })).toBeNull();
    });

    it('throws a not found problem when the row is already soft deleted', async () => {
      const { id } = await submissions().create(newSubmission());
      await submissions().delete({ id });

      await expect(submissions().delete({ id })).rejects.toBeInstanceOf(NotFoundProblem);
    });

    it('removes the row when told to hard delete, even if it is soft deleted', async () => {
      const { id } = await submissions().create(newSubmission());
      await submissions().delete({ id });

      const result = await submissions().delete({ id }, { hard: true });

      expect(result).toMatchObject({ id });
      expect(await storedSubmission(id)).toBeUndefined();
    });

    it('removes a row of a table that is not soft deleted', async () => {
      const { id } = await users().create(newUser());

      await users().delete({ id });

      expect(await users().findUnique({ id }, { includeDeleted: true })).toBeNull();
    });

    it('throws a not found problem when no row has the key', async () => {
      await expect(users().delete({ sub: 'missing' })).rejects.toBeInstanceOf(NotFoundProblem);
    });

    it('throws a foreign key problem when other rows still refer to the row', async () => {
      await identityProviders().create({ idp: 'idir' });
      await users().create(newUser({ idp: 'idir' }));

      const result = identityProviders().delete({ idp: 'idir' });

      await expect(result).rejects.toBeInstanceOf(ForeignKeyProblem);
      await expect(result).rejects.toMatchObject({ status: 409 });
    });
  });

  describe('deleteMany', () => {
    it('soft deletes the matching rows and counts them', async () => {
      const victoria = await submissions().create(newSubmission({ city: 'Victoria' }));
      const nanaimo = await submissions().create(newSubmission({ city: 'Nanaimo' }));

      const result = await submissions().deleteMany((eb) => eb('city', '=', 'Victoria'));

      expect(result).toEqual({ count: 1 });
      expect(await storedSubmission(victoria.id)).toEqual({ deleted_at: expect.any(Date), deleted_by: PRINCIPAL });
      expect(await storedSubmission(nanaimo.id)).toEqual({ deleted_at: null, deleted_by: null });
    });

    it('does not count rows that are already soft deleted', async () => {
      const { id } = await submissions().create(newSubmission());
      await submissions().delete({ id });

      expect(await submissions().deleteMany((eb) => eb('id', '=', id))).toEqual({ count: 0 });
    });

    it('removes the matching rows when told to hard delete, soft deleted ones included', async () => {
      const { id } = await submissions().create(newSubmission());
      await submissions().create(newSubmission());
      await submissions().delete({ id });

      const result = await submissions().deleteMany((eb) => eb('id', '=', id), { hard: true });

      expect(result).toEqual({ count: 1 });
      expect(await storedSubmission(id)).toBeUndefined();
    });

    it('removes the matching rows of a table that is not soft deleted', async () => {
      await users().create(newUser({ active: false }));
      await users().create(newUser({ active: true }));

      const result = await users().deleteMany((eb) => eb('active', '=', false));

      expect(result).toEqual({ count: 1 });
      expect(await users().count((query) => query.where('active', '=', false))).toBe(0);
    });
  });
});
