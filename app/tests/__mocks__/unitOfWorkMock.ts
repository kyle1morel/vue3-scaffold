import { mockDeep } from 'vitest-mock-extended';

import type { TransactionClient } from '#src/db/client';
import type { Repositories } from '#src/db/unitOfWork';

export const mockRepos = mockDeep<Repositories>();
export const mockTx = {} as TransactionClient;

vi.mock('#src/db/unitOfWork', () => ({
  __esModule: true,
  unitOfWork: {
    execute: vi.fn(async (fn: (repos: Repositories, tx: TransactionClient) => unknown) => fn(mockRepos, mockTx)),
    executeRaw: vi.fn(
      async (fn: (tx: TransactionClient, principal: string) => unknown, _opts?: unknown, principal = 'SYS') =>
        fn(mockTx, principal)
    ),
    read: vi.fn(async (fn: (repos: Repositories) => unknown) => fn(mockRepos))
  }
}));
