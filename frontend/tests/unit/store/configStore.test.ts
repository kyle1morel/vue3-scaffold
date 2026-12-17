import { createPinia, setActivePinia } from 'pinia';

import { getConfig } from '@/services/config';
import { useConfigStore } from '@/store/configStore';

// Mocks

vi.mock('@/services/config', () => ({
  getConfig: vi.fn()
}));

// Fixtures

// Mount

// Tests

describe('configStore', () => {
  const mockGetConfig = vi.mocked(getConfig);

  beforeEach(() => {
    vi.clearAllMocks();

    setActivePinia(createPinia());
  });

  describe('init', () => {
    it('loads config from the service', async () => {
      const config = {
        apiUrl: 'https://api.example.com',
        featureFlag: true
      };

      mockGetConfig.mockResolvedValue(config as never);

      const store = useConfigStore();

      await store.init();

      expect(mockGetConfig).toHaveBeenCalledTimes(1);
      expect(mockGetConfig).toHaveBeenCalledWith();

      expect(store.config).toEqual(config);
      expect(store.getConfig).toEqual(config);
    });

    it('propagates service errors, keeping the existing config', async () => {
      const store = useConfigStore();

      const existingConfig = {
        apiUrl: 'https://existing.example.com'
      };

      store.config = existingConfig as never;

      const error = new Error('config load failed');

      mockGetConfig.mockRejectedValue(error);

      await expect(store.init()).rejects.toThrow(error);

      expect(store.config).toEqual(existingConfig);
      expect(store.getConfig).toEqual(existingConfig);
    });
  });
});
