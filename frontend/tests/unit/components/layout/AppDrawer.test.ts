import { enableAutoUnmount, flushPromises } from '@vue/test-utils';

import AppDrawer from '@/components/layout/AppDrawer.vue';

import { mockAuthNStore, resetMockAuthNStore } from '../../../mockAuthNStore';
import { mountComponent } from '../../../mountComponent';

// Mocks

vi.mock('@/store/authnStore', () => ({
  default: () => mockAuthNStore,
  useAuthNStore: () => mockAuthNStore
}));

// Fixtures

// Mount

async function mountAppDrawer({ open = true }: { open?: boolean } = {}) {
  const { wrapper } = mountComponent(AppDrawer);
  const press = async () => {
    await wrapper.find('button').trigger('click');
    await flushPromises();
  };
  if (open) await press();

  // The drawer teleports to the body, outside the wrapper.
  const nav = () => document.body.querySelector('nav');
  const labels = (selector: string) =>
    [...document.body.querySelectorAll(selector)].map((item) => item.textContent?.trim());

  return { wrapper, press, nav, labels };
}

beforeEach(() => {
  resetMockAuthNStore();
});

// An open drawer teleports to the body and outlives its test, re-rendering when a later test changes the auth mock.
enableAutoUnmount(afterEach);

// Tests

describe('AppDrawer', () => {
  describe('user interaction', () => {
    it('stays closed until the menu button is clicked', async () => {
      const { nav, press } = await mountAppDrawer({ open: false });
      expect(nav()).toBeNull();

      await press();

      expect(nav()).not.toBeNull();
    });
  });

  describe('rendering', () => {
    it('shows only public items when logged out', async () => {
      const { labels } = await mountAppDrawer();

      expect(labels('nav > ul > li')).toEqual(['Home']);
    });

    it('shows every item when logged in, with the demo pages nested under Demo', async () => {
      mockAuthNStore.getIsAuthenticated.value = true;

      const { labels } = await mountAppDrawer();

      expect(labels('nav > ul > li > :first-child')).toEqual(['Home', 'Demo', 'Developer']);
      expect(labels('nav ul ul li')).toEqual(['Demo form', 'Submissions', 'Components']);
    });
  });
});
