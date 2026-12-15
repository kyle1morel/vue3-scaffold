import { PostgresDriver, sql } from 'kysely';

import { useTestDatabase } from '#tests/helpers/testDatabase';
import { newUser } from '#tests/helpers/rows';
import { UnitOfWork } from '#src/db/unitOfWork';
import { UserRepository } from '#src/repositories/index';
import { requestContext } from '#src/types/context';
import { SYSTEM_ID } from '#src/utils/constants';

import type { TransactionClient } from '#src/db/client';

const database = useTestDatabase();

const unitOfWork = () => new UnitOfWork(database.db);

const show = async (tx: TransactionClient, setting: 'statement_timeout' | 'transaction_isolation') =>
  (await sql<{ value: string }>`SELECT current_setting(${setting}) AS value`.execute(tx)).rows[0]?.value;

const deletedBy = async () =>
  (
    await sql<{ updated_by_username: string | null }>`
      SELECT updated_by_username FROM audit.logged_actions WHERE action = 'DELETE'`.execute(database.raw)
  ).rows.map((row) => row.updated_by_username);

describe('UnitOfWork', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('execute', () => {
    it('commits the writes of the repositories and returns the result', async () => {
      const data = newUser();

      const result = await unitOfWork().execute(async ({ user }) => user.create(data));

      expect(result).toMatchObject({ id: data.id });
      expect(await new UserRepository(database.db, 'other').findById(data.id)).toEqual(result);
    });

    it('rolls back every write when the callback throws', async () => {
      const data = newUser();
      const error = new Error('fails');

      const result = unitOfWork().execute(async ({ identityProvider, user }) => {
        await identityProvider.create({ idp: 'idir' });
        await user.create({ ...data, idp: 'idir' });
        throw error;
      });

      await expect(result).rejects.toBe(error);
      expect(await new UserRepository(database.db, 'other').findById(data.id)).toBeNull();
    });

    it('gives each repository once, bound to the transaction it passes', async () => {
      const data = newUser();

      await unitOfWork().execute(async (repos, tx) => {
        expect(repos.user).toBe(repos.user);
        await repos.user.create(data);
        const { rows } = await sql`SELECT id FROM app."user" WHERE id = ${data.id}`.execute(tx);
        expect(rows).toHaveLength(1);
      });
    });

    it('stamps writes with the principal it is given', async () => {
      const result = await unitOfWork().execute(async ({ user }) => user.create(newUser()), {}, 'given');

      expect(result.createdBy).toBe('given');
    });

    it('stamps writes with the principal of the request when given none', async () => {
      const result = await requestContext.run({ principal: 'requester' }, () =>
        unitOfWork().execute(async ({ user }) => user.create(newUser()))
      );

      expect(result.createdBy).toBe('requester');
    });

    it('stamps writes with the system user when there is no request', async () => {
      const result = await unitOfWork().execute(async ({ user }) => user.create(newUser()));

      expect(result.createdBy).toBe(SYSTEM_ID);
    });

    it('credits deletes in the audit log to the principal', async () => {
      const { id } = await new UserRepository(database.db, 'creator').create(newUser());

      await unitOfWork().execute(async ({ user }) => user.delete({ id }), {}, 'deleter');

      expect(await deletedBy()).toEqual(['deleter']);
    });

    it('reads committed data and stops statements after 10 seconds unless told otherwise', async () => {
      await unitOfWork().execute(async (_, tx) => {
        expect(await show(tx, 'transaction_isolation')).toBe('read committed');
        expect(await show(tx, 'statement_timeout')).toBe('10s');
      });
    });

    it('uses the isolation level and timeout it is given', async () => {
      await unitOfWork().execute(
        async (_, tx) => {
          expect(await show(tx, 'transaction_isolation')).toBe('serializable');
          expect(await show(tx, 'statement_timeout')).toBe('2500ms');
        },
        { isolationLevel: 'serializable', timeout: 2500 }
      );
    });

    it('rolls back work that takes longer than the timeout', async () => {
      const data = newUser();

      const result = unitOfWork().execute(
        async ({ user }) => {
          await user.create(data);
          await new Promise((resolve) => setTimeout(resolve, 300));
        },
        { timeout: 100 }
      );

      await expect(result).rejects.toThrow('Transaction took longer than 100ms');
      expect(await new UserRepository(database.db, 'other').findById(data.id)).toBeNull();
    });
  });

  describe('work that is still going when the transaction rolls back', () => {
    // Resolves just after a rollback is sent, while it is still in progress
    const rollingBack = () => {
      const { promise, resolve } = Promise.withResolvers<void>();
      const rollback = PostgresDriver.prototype.rollbackTransaction;
      vi.spyOn(PostgresDriver.prototype, 'rollbackTransaction').mockImplementation(function (
        this: PostgresDriver,
        connection
      ) {
        setImmediate(resolve);
        return rollback.call(this, connection);
      });
      return promise;
    };

    const savedUsers = () =>
      new UserRepository(database.db, 'other').count((query) => query.where('id', '!=', SYSTEM_ID));

    it('saves nothing after a query that was running at the deadline', async () => {
      let late: Promise<unknown> | undefined;

      const result = unitOfWork().execute(
        async ({ user }, tx) => {
          await sql`SELECT pg_sleep(0.3)`.execute(tx);
          late = user.create(newUser());
          await late;
        },
        { timeout: 100 }
      );

      await expect(result).rejects.toThrow('Transaction took longer than 100ms');
      await expect(late).rejects.toMatchObject({ status: 500 });
      expect(await savedUsers()).toBe(0);
    });

    it('saves nothing when no query was running at the deadline', async () => {
      const rollbackSent = rollingBack();
      let late: Promise<unknown> | undefined;

      const result = unitOfWork().execute(
        async ({ user }) => {
          await rollbackSent;
          late = user.create(newUser());
          await late;
        },
        { timeout: 100 }
      );

      await expect(result).rejects.toThrow('Transaction took longer than 100ms');
      await expect(late).rejects.toMatchObject({ status: 500 });
      expect(await savedUsers()).toBe(0);
    });

    it('saves nothing when one of several parallel tasks fails', async () => {
      const rollbackSent = rollingBack();
      const error = new Error('fails');
      let late: Promise<unknown> | undefined;

      const result = unitOfWork().execute(async ({ user }) => {
        late = rollbackSent.then(() => user.create(newUser()));
        await Promise.all([late, Promise.reject(error)]);
      });

      await expect(result).rejects.toBe(error);
      await expect(late).rejects.toMatchObject({ status: 500 });
      expect(await savedUsers()).toBe(0);
    });

    it('lets the next transaction use the connection', async () => {
      const failed = unitOfWork().execute(async () => Promise.reject(new Error('fails')));
      await expect(failed).rejects.toThrow('fails');

      await unitOfWork().execute(async ({ user }) => user.create(newUser()));

      expect(await savedUsers()).toBe(1);
    });
  });

  describe('executeRaw', () => {
    it('passes the transaction and the principal it is given', async () => {
      await unitOfWork().executeRaw(
        async (tx, principal) => {
          expect(principal).toBe('given');
          expect(await show(tx, 'transaction_isolation')).toBe('repeatable read');
        },
        { isolationLevel: 'repeatable read' },
        'given'
      );
    });

    it('passes the principal of the request when given none', async () => {
      const principal = await requestContext.run({ principal: 'requester' }, () =>
        unitOfWork().executeRaw(async (_, principal) => principal)
      );

      expect(principal).toBe('requester');
    });

    it('passes the system user when there is no request', async () => {
      expect(await unitOfWork().executeRaw(async (_, principal) => principal)).toBe(SYSTEM_ID);
    });
  });

  describe('read', () => {
    it('runs the callback without a transaction and returns its result', async () => {
      const created = await new UserRepository(database.db, 'creator').create(newUser());
      const transaction = vi.spyOn(database.db, 'transaction');

      const result = await unitOfWork().read(async ({ user }) => user.findById(created.id));

      expect(result).toEqual(created);
      expect(transaction).toHaveBeenCalledTimes(0);
    });

    it('propagates errors from the callback', async () => {
      const error = new Error('fails');

      await expect(unitOfWork().read(async () => Promise.reject(error))).rejects.toBe(error);
    });
  });
});
