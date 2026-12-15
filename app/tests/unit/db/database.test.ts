import { useTestDatabase } from '#tests/helpers/testDatabase';

import type * as DatabaseModule from '#src/db/database';

const { mockLog } = vi.hoisted(() => ({ mockLog: { debug: vi.fn(), error: vi.fn() } }));

vi.mock('#src/utils/log', () => ({
  getLogger: () => mockLog
}));

const database = useTestDatabase();

/**
 * Loads the real database module, which connects with the SERVER_DB_* variables.
 * @param address - The host:port to connect to.
 * @returns The module.
 */
const loadDatabase = async (address: string) => {
  const [host, port] = address.split(':');
  vi.stubEnv('SERVER_DB_HOST', host);
  vi.stubEnv('SERVER_DB_PORT', port);
  vi.stubEnv('SERVER_DB_USERNAME', 'postgres');
  vi.stubEnv('SERVER_DB_DATABASE', 'postgres');
  vi.resetModules();
  return vi.importActual<typeof DatabaseModule>('#src/db/database');
};

describe('checkDatabaseHealth', () => {
  let loaded: typeof DatabaseModule | undefined;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(async () => {
    await loaded?.db.destroy();
    loaded = undefined;
    vi.unstubAllEnvs();
  });

  it('returns true when the database answers', async () => {
    loaded = await loadDatabase(database.address);

    expect(await loaded.checkDatabaseHealth()).toBe(true);
    expect(mockLog.error).toHaveBeenCalledTimes(0);
  });

  it('returns false and logs the error when the database cannot be reached', async () => {
    // Nothing listens on port 1
    loaded = await loadDatabase('127.0.0.1:1');

    expect(await loaded.checkDatabaseHealth()).toBe(false);
    expect(mockLog.error).toHaveBeenCalledTimes(1);
    expect(mockLog.error).toHaveBeenCalledWith(expect.any(Error), 'Database is unhealthy');
  });
});
