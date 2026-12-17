import { RouterLinkStub } from '@vue/test-utils';

import { RouteName } from '@/utils/enums';
import HomeView from '@/views/HomeView.vue';

import { expectNoAxeViolations } from '../../expectNoAxeViolations';
import { mockAuthNStore, resetMockAuthNStore } from '../../mockAuthNStore';
import { mountComponent } from '../../mountComponent';

// Mocks

vi.mock('@/store/authnStore', () => ({
  default: () => mockAuthNStore,
  useAuthNStore: () => mockAuthNStore
}));

// Fixtures

// Mount

function mountHomeView() {
  const { wrapper } = mountComponent(HomeView);

  return { wrapper };
}

beforeEach(() => {
  resetMockAuthNStore();
});

// Tests

describe('HomeView', () => {
  describe('rendering', () => {
    it('shows no links when logged out', () => {
      const { wrapper } = mountHomeView();

      expect(wrapper.findAllComponents(RouterLinkStub)).toHaveLength(0);
    });

    it('links to each demo page when logged in', () => {
      mockAuthNStore.getIsAuthenticated.value = true;

      const { wrapper } = mountHomeView();

      expect(wrapper.findAllComponents(RouterLinkStub).map((link) => link.props('to'))).toEqual([
        { name: RouteName.DEMO_FORM },
        { name: RouteName.SUBMISSIONS },
        { name: RouteName.COMPONENTS },
        { name: RouteName.DEVELOPER }
      ]);
    });
  });

  describe('accessibility', () => {
    it.each([
      ['out', false],
      ['in', true]
    ])('has no axe violations when logged %s', async (_, isAuthenticated) => {
      mockAuthNStore.getIsAuthenticated.value = isAuthenticated;
      const { wrapper } = mountHomeView();

      await expectNoAxeViolations(wrapper.element);
    });
  });
});
