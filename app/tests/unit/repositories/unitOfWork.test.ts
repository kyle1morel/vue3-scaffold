import { Prisma } from '#src/db/generated/client/client';

import { prismaTxMock } from '#tests/__mocks__/prismaMock';
import prisma from '#src/db/database';
import { unitOfWork } from '#src/db/unitOfWork';
import { requestContext } from '#src/types/context';
import { SYSTEM_ID } from '#src/utils/constants';

// Mock requestContext to control the AsyncLocalStorage output during tests
vi.mock('#src/types/context', () => ({
  requestContext: {
    getStore: vi.fn()
  }
}));

describe('UnitOfWork', () => {
  beforeEach(() => {
    vi.clearAllMocks();

    // Intercept Prisma's $transaction to immediately execute the callback with our transaction mock
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    vi.mocked(prisma.$transaction).mockImplementation(async (callback: any) => {
      return callback(prismaTxMock);
    });
  });

  describe('execute', () => {
    const allRepositories = ['identityProvider', 'submission', 'user'] as const;

    it('invokes the callback with a RepositoryProvider and the transaction mock', async () => {
      const result = await unitOfWork.execute(async (repos, tx) => {
        expect(tx).toBe(prismaTxMock);
        expect(repos).toBeDefined();
        return 'success';
      });

      expect(result).toBe('success');
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    });

    it('sets the audit principal for the transaction before running the callback', async () => {
      const callback = vi.fn(async () => undefined);

      await unitOfWork.execute(callback, {}, 'custom-principal');

      expect(prismaTxMock.$executeRaw).toHaveBeenCalledTimes(1);
      expect(prismaTxMock.$executeRaw).toHaveBeenCalledWith(
        ["SELECT set_config('audit.principal', ", ', true)'],
        'custom-principal'
      );
      expect(prismaTxMock.$executeRaw.mock.invocationCallOrder[0]).toBeLessThan(callback.mock.invocationCallOrder[0]);
    });

    it.each(allRepositories)('lazy loads and caches the %s repository', async (repoName) => {
      await unitOfWork.execute(async (repos) => {
        // Access the repository via the getter
        const repoInstance1 = repos[repoName];

        // Access it a second time to trigger the cache
        const repoInstance2 = repos[repoName];

        // Assert it instantiated successfully
        expect(repoInstance1).toBeDefined();
        expect(typeof repoInstance1).toBe('object');

        // Assert the exact same object reference is returned (caching works)
        expect(repoInstance1).toBe(repoInstance2);
      });
    });

    it('passes default transaction options to Prisma', async () => {
      await unitOfWork.execute(async () => 'test');

      expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        maxWait: 2000,
        timeout: 10000
      });
    });

    it('passes custom transaction options to Prisma', async () => {
      const customOpts = {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        maxWait: 5000,
        timeout: 20000
      };

      await unitOfWork.execute(async () => 'test', customOpts);

      expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), customOpts);
    });

    it('uses the requestContext principal if none is provided', async () => {
      vi.mocked(requestContext.getStore).mockReturnValue({ principal: 'context-user' } as never);

      await unitOfWork.execute(async (repos) => {
        expect(repos.user).toBeDefined();
      });

      expect(requestContext.getStore).toHaveBeenCalledTimes(1);
    });

    it('falls back to SYSTEM_ID if no principal or context is available', async () => {
      vi.mocked(requestContext.getStore).mockReturnValue(undefined);

      await unitOfWork.execute(async (repos) => {
        expect(repos.user).toBeDefined();
      });

      expect(requestContext.getStore).toHaveBeenCalledTimes(1);
    });
  });

  describe('read', () => {
    it('runs the callback without a transaction and returns its result', async () => {
      const result = await unitOfWork.read(async (repos) => {
        expect(repos.user).toBeDefined();
        return 'read-success';
      });

      expect(result).toBe('read-success');
      expect(prisma.$transaction).toHaveBeenCalledTimes(0);
    });

    it('binds repositories to the base client', async () => {
      vi.mocked(prisma.user.findUnique).mockResolvedValue(null);

      await unitOfWork.read(async ({ user }) => await user.findUnique({ where: { id: 'user-id' } }));

      expect(prisma.user.findUnique).toHaveBeenCalledTimes(1);
      expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { id: 'user-id' } });
      expect(prismaTxMock.user.findUnique).toHaveBeenCalledTimes(0);
    });

    it('propagates errors from the callback', async () => {
      const error = new Error('read failed');

      await expect(unitOfWork.read(async () => Promise.reject(error))).rejects.toThrow(error);
    });
  });

  describe('executeRaw', () => {
    it('invokes the callback with the raw transaction client and principal', async () => {
      const callback = vi.fn(async () => 'raw-success');

      const result = await unitOfWork.executeRaw(callback, {}, 'custom-principal');

      expect(result).toBe('raw-success');
      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(callback).toHaveBeenCalledTimes(1);
      expect(callback).toHaveBeenCalledWith(prismaTxMock, 'custom-principal');
    });

    it('sets the audit principal for the transaction before running the callback', async () => {
      const callback = vi.fn(async () => undefined);

      await unitOfWork.executeRaw(callback, {}, 'custom-principal');

      expect(prismaTxMock.$executeRaw).toHaveBeenCalledTimes(1);
      expect(prismaTxMock.$executeRaw).toHaveBeenCalledWith(
        ["SELECT set_config('audit.principal', ", ', true)'],
        'custom-principal'
      );
      expect(prismaTxMock.$executeRaw.mock.invocationCallOrder[0]).toBeLessThan(callback.mock.invocationCallOrder[0]);
    });

    it('prefers an explicit principal over the requestContext principal', async () => {
      vi.mocked(requestContext.getStore).mockReturnValue({ principal: 'context-user' } as never);
      const callback = vi.fn(async () => undefined);

      await unitOfWork.executeRaw(callback, {}, 'custom-principal');

      expect(callback).toHaveBeenCalledTimes(1);
      expect(callback).toHaveBeenCalledWith(prismaTxMock, 'custom-principal');
    });

    it('uses the requestContext principal if none is provided', async () => {
      vi.mocked(requestContext.getStore).mockReturnValue({ principal: 'context-user' } as never);
      const callback = vi.fn(async () => undefined);

      await unitOfWork.executeRaw(callback);

      expect(requestContext.getStore).toHaveBeenCalledTimes(1);
      expect(callback).toHaveBeenCalledTimes(1);
      expect(callback).toHaveBeenCalledWith(prismaTxMock, 'context-user');
    });

    it('falls back to SYSTEM_ID if no principal or context is available', async () => {
      vi.mocked(requestContext.getStore).mockReturnValue(undefined);
      const callback = vi.fn(async () => undefined);

      await unitOfWork.executeRaw(callback);

      expect(requestContext.getStore).toHaveBeenCalledTimes(1);
      expect(callback).toHaveBeenCalledTimes(1);
      expect(callback).toHaveBeenCalledWith(prismaTxMock, SYSTEM_ID);
    });

    it('passes custom transaction options to Prisma', async () => {
      const customOpts = {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadUncommitted,
        maxWait: 1000,
        timeout: 5000
      };

      await unitOfWork.executeRaw(async () => 'test', customOpts);

      expect(prisma.$transaction).toHaveBeenCalledTimes(1);
      expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), customOpts);
    });
  });
});
