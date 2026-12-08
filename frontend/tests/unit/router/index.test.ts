import { createPinia, setActivePinia } from 'pinia';

import getRouter from '@/router';
import { useAppStore } from '@/store';
import { RouteName } from '@/utils/enums';

import { mockAuthNStore, resetMockAuthNStore } from '../../mockAuthNStore';

// Mocks

const { getUser } = vi.hoisted(() => ({ getUser: vi.fn() }));

vi.mock('@/services/auth', () => ({
  default: class {
    getUser = getUser;
  }
}));

vi.mock('@/store/authnStore', () => ({
  default: () => mockAuthNStore,
  useAuthNStore: () => mockAuthNStore
}));

vi.mock('@/store/configStore', () => {
  const store = { init: vi.fn() };
  return { default: () => store, useConfigStore: () => store };
});

vi.mock('@/views/oidc/OidcLoginView.vue', () => ({ default: { render: () => null } }));

// Fixtures

// Mount

beforeEach(() => {
  setActivePinia(createPinia());
  vi.clearAllMocks();
  resetMockAuthNStore();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  sessionStorage.clear();
});

// Tests

describe('router', () => {
  describe('loading indicator', () => {
    it('ends loading for a navigation the auth guard redirects', async () => {
      getUser.mockResolvedValue(null);
      const appStore = useAppStore();
      const router = getRouter();

      await router.push({ name: RouteName.COMPONENTS });
      vi.advanceTimersByTime(300);

      expect(getUser).toHaveBeenCalledTimes(1);
      expect(getUser).toHaveBeenCalledWith();
      expect(router.currentRoute.value.name).toBe(RouteName.OIDC_LOGIN);
      expect(appStore.getLoadingCalls).toBe(0);
      expect(appStore.loadingInterval).toBeUndefined();
    });
  });
});
