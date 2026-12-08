import { TEST_IDIR_USER_1 } from '#tests/unit/data/index';
import { prismaTxMock } from '#tests/__mocks__/prismaMock';
import { Prisma } from '#prismaClient';
import { DatabaseProblem, NotFoundProblem } from '#src/db/errors';
import { ReadableRepository } from '#src/repositories/readable';

import type { Mock } from 'vitest';
import type { PrismaTransactionClient } from '#src/db/database';

const { mockLog } = vi.hoisted(() => ({ mockLog: { error: vi.fn() } }));

vi.mock('#src/utils/log', () => ({
  getLogger: () => mockLog
}));

beforeEach(() => {
  vi.clearAllMocks();
});

// Tiny concrete subclass exposing the protected constructor over a real (deep-mocked) delegate.
class TestReadableRepository extends ReadableRepository<PrismaTransactionClient['user']> {
  constructor(softDeleteEnabled = false) {
    super(prismaTxMock.user, softDeleteEnabled);
  }
}

describe('ReadableRepository', () => {
  describe('execute error handling', () => {
    it('turns a P2025 from findFirstOrThrow into a not found problem without logging it', async () => {
      const repo = new TestReadableRepository();
      prismaTxMock.user.findFirstOrThrow.mockRejectedValueOnce(
        new Prisma.PrismaClientKnownRequestError('No record was found', { code: 'P2025', clientVersion: 'test' })
      );

      const result = repo.findFirstOrThrow({ where: { id: 'e1' } });

      await expect(result).rejects.toBeInstanceOf(NotFoundProblem);
      await expect(result).rejects.toMatchObject({ status: 404 });
      expect(mockLog.error).not.toHaveBeenCalled();
    });

    it.each(['count', 'findMany', 'findFirst', 'findFirstOrThrow', 'findUnique'] as const)(
      'turns an unknown error from %s into a database problem and logs the original',
      async (method) => {
        const repo = new TestReadableRepository();
        const error = new Error('Connection lost');
        // Indexing the deep mock with a union of method names is too deep for tsc to resolve.
        (prismaTxMock.user[method] as Mock).mockRejectedValueOnce(error);
        const read = repo[method] as (args: unknown) => Promise<unknown>;

        const result = read.call(repo, { where: { id: 'e1' } });

        await expect(result).rejects.toBeInstanceOf(DatabaseProblem);
        await expect(result).rejects.toMatchObject({ status: 500 });
        expect(mockLog.error).toHaveBeenCalledTimes(1);
        expect(mockLog.error).toHaveBeenCalledWith(error);
      }
    );
  });

  describe('count', () => {
    it('passes args through to the delegate and returns the result', async () => {
      const repo = new TestReadableRepository();
      prismaTxMock.user.count.mockResolvedValueOnce(3);

      const result = await repo.count({ where: { id: 'e1' } });

      expect(prismaTxMock.user.count).toHaveBeenCalledTimes(1);
      expect(prismaTxMock.user.count).toHaveBeenCalledWith({ where: { id: 'e1' } });
      expect(result).toBe(3);
    });
  });

  describe('findMany', () => {
    it('passes args through to the delegate and returns the result', async () => {
      const repo = new TestReadableRepository();
      prismaTxMock.user.findMany.mockResolvedValueOnce([TEST_IDIR_USER_1]);

      const result = await repo.findMany({ where: { id: 'e1' } });

      expect(prismaTxMock.user.findMany).toHaveBeenCalledTimes(1);
      expect(prismaTxMock.user.findMany).toHaveBeenCalledWith({ where: { id: 'e1' } });
      expect(result).toStrictEqual([TEST_IDIR_USER_1]);
    });
  });

  describe('findFirst', () => {
    it('passes args through to the delegate and returns the result', async () => {
      const repo = new TestReadableRepository();
      prismaTxMock.user.findFirst.mockResolvedValueOnce(TEST_IDIR_USER_1);

      const result = await repo.findFirst({ where: { id: 'e1' } });

      expect(prismaTxMock.user.findFirst).toHaveBeenCalledTimes(1);
      expect(prismaTxMock.user.findFirst).toHaveBeenCalledWith({ where: { id: 'e1' } });
      expect(result).toStrictEqual(TEST_IDIR_USER_1);
    });
  });

  describe('findFirstOrThrow', () => {
    it('passes args through to the delegate and returns the result', async () => {
      const repo = new TestReadableRepository();
      prismaTxMock.user.findFirstOrThrow.mockResolvedValueOnce(TEST_IDIR_USER_1);

      const result = await repo.findFirstOrThrow({ where: { id: 'e1' } });

      expect(prismaTxMock.user.findFirstOrThrow).toHaveBeenCalledTimes(1);
      expect(prismaTxMock.user.findFirstOrThrow).toHaveBeenCalledWith({ where: { id: 'e1' } });
      expect(result).toStrictEqual(TEST_IDIR_USER_1);
    });
  });

  describe('findUnique', () => {
    it('passes args through to the delegate and returns the result', async () => {
      const repo = new TestReadableRepository();
      prismaTxMock.user.findUnique.mockResolvedValueOnce(TEST_IDIR_USER_1);

      const result = await repo.findUnique({ where: { id: 'e1' } });

      expect(prismaTxMock.user.findUnique).toHaveBeenCalledTimes(1);
      expect(prismaTxMock.user.findUnique).toHaveBeenCalledWith({ where: { id: 'e1' } });
      expect(result).toStrictEqual(TEST_IDIR_USER_1);
    });
  });

  describe('findUniqueOrThrow', () => {
    it('returns the entity when one is found', async () => {
      const repo = new TestReadableRepository();
      prismaTxMock.user.findUnique.mockResolvedValueOnce(TEST_IDIR_USER_1);

      const result = await repo.findUniqueOrThrow({ where: { id: 'e1' } });

      expect(prismaTxMock.user.findUnique).toHaveBeenCalledWith({ where: { id: 'e1' } });
      expect(result).toStrictEqual(TEST_IDIR_USER_1);
    });

    it('throws when no entity is found', async () => {
      const repo = new TestReadableRepository();
      prismaTxMock.user.findUnique.mockResolvedValueOnce(null);

      await expect(repo.findUniqueOrThrow({ where: { id: 'e1' } })).rejects.toThrow(
        '[404] Record Not Found (/problems/not-found)'
      );
    });
  });

  describe('withNotDeleted', () => {
    it('adds deletedAt:null when soft delete is enabled and includeDeleted is not set', async () => {
      const repo = new TestReadableRepository(true);
      prismaTxMock.user.findMany.mockResolvedValueOnce([]);

      await repo.findMany({ where: { id: 'e1' } });

      expect(prismaTxMock.user.findMany).toHaveBeenCalledWith({
        where: { id: 'e1', deletedAt: null }
      });
    });

    it('defaults to a where with deletedAt:null when soft delete is enabled and no args are given', async () => {
      const repo = new TestReadableRepository(true);
      prismaTxMock.user.findMany.mockResolvedValueOnce([]);

      await repo.findMany();

      expect(prismaTxMock.user.findMany).toHaveBeenCalledWith({ where: { deletedAt: null } });
    });

    it.each(['count', 'findMany', 'findFirst', 'findFirstOrThrow', 'findUnique'] as const)(
      'passes includeDeleted through to the filterDeleted extension for %s',
      async (method) => {
        const repo = new TestReadableRepository(true);
        const read = repo[method] as (args: unknown, options: { includeDeleted: boolean }) => Promise<unknown>;

        await read.call(repo, { where: { id: 'e1' } }, { includeDeleted: true });

        expect(prismaTxMock.user[method]).toHaveBeenCalledWith({ where: { id: 'e1' }, includeDeleted: true });
      }
    );

    it('passes includeDeleted through when no args are given', async () => {
      const repo = new TestReadableRepository(true);

      await repo.findMany(undefined, { includeDeleted: true });

      expect(prismaTxMock.user.findMany).toHaveBeenCalledWith({ includeDeleted: true });
    });

    it('passes includeDeleted through when soft delete is disabled', async () => {
      // The extension filters every model with deletedAt, regardless of this repository setting.
      const repo = new TestReadableRepository(false);

      await repo.findMany({ where: { id: 'e1' } }, { includeDeleted: true });

      expect(prismaTxMock.user.findMany).toHaveBeenCalledWith({ where: { id: 'e1' }, includeDeleted: true });
    });

    it('does not add deletedAt:null when soft delete is disabled', async () => {
      const repo = new TestReadableRepository(false);
      prismaTxMock.user.findMany.mockResolvedValueOnce([]);

      await repo.findMany({ where: { id: 'e1' } });

      expect(prismaTxMock.user.findMany).toHaveBeenCalledWith({ where: { id: 'e1' } });
    });
  });
});
