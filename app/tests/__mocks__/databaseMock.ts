import { vi } from 'vitest';

// Unit tests never reach a real database. Repository tests build their own client on PGlite with useTestDatabase()
// from #tests/helpers/testDatabase, and everything else mocks the repositories or unitOfWork.
vi.mock('#src/db/database', async () => {
  const client = await vi.importActual<typeof import('#src/db/client')>('#src/db/client');
  const unreachable = new Proxy(
    {},
    {
      get: (_, property) => {
        throw new Error(`Unit tests can't use the app's database client (db.${String(property)})`);
      }
    }
  );

  return { ...client, db: unreachable, checkDatabaseHealth: vi.fn() };
});
