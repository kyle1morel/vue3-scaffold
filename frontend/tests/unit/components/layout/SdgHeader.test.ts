import { RouterLinkStub } from '@vue/test-utils';

import SdgHeader from '@/components/layout/SdgHeader.vue';
import { RouteName } from '@/utils/enums';

import { mockAuthNStore, resetMockAuthNStore } from '../../../mockAuthNStore';
import { mockRouter, resetMockRouter } from '../../../mockRouter';
import { mountComponent } from '../../../mountComponent';

// Mocks

vi.mock('@/store/authnStore', () => ({
  default: () => mockAuthNStore,
  useAuthNStore: () => mockAuthNStore
}));

vi.mock('vue-router', () => ({
  useRouter: () => ({ ...mockRouter, resolve: ({ name }: { name: string }) => ({ href: `/${name}` }) })
}));

// Fixtures

const testProfile = {
  sub: 'test-sub',
  iss: 'test-issuer',
  aud: 'test-audience',
  exp: 0,
  iat: 0,
  name: 'Jane Doe',
  display_name: 'jdoe'
};

// Mount

function mountSdgHeader({ profile }: { profile?: typeof mockAuthNStore.getProfile.value } = {}) {
  mockAuthNStore.getIsAuthenticated.value = !!profile;
  mockAuthNStore.getProfile.value = profile;
  const { wrapper } = mountComponent(SdgHeader);

  return { wrapper, header: wrapper.find('sdg-header') };
}

beforeEach(() => {
  resetMockAuthNStore();
  resetMockRouter();
});

// Tests

describe('SdgHeader', () => {
  describe('rendering', () => {
    it('shows the app name, log in and only the home link when logged out', () => {
      const { wrapper, header } = mountSdgHeader();

      expect(header.attributes('site-title')).toBe('Vue 3 Scaffold');
      expect(header.attributes('login-href')).toBe(`/${RouteName.OIDC_LOGIN}`);
      expect(header.attributes('user-name')).toBeUndefined();
      expect(wrapper.findAllComponents(RouterLinkStub).map((link) => link.props('to'))).toEqual([
        { name: RouteName.HOME }
      ]);
    });

    it('shows the user and every link, in the nav slot, when logged in', () => {
      const { wrapper, header } = mountSdgHeader({ profile: testProfile });

      expect(header.attributes('login-href')).toBeUndefined();
      expect(header.attributes('user-name')).toBe('Jane Doe');
      expect(wrapper.findAllComponents(RouterLinkStub).map((link) => link.props('to'))).toEqual([
        { name: RouteName.HOME },
        { name: RouteName.DEMO_FORM },
        { name: RouteName.SUBMISSIONS },
        { name: RouteName.COMPONENTS },
        { name: RouteName.DEVELOPER }
      ]);
      // The header shows only the links in its slot
      expect(header.findAll('a:not([slot="nav"])')).toHaveLength(0);
    });

    it.each([
      ['display_name when there is no name', { ...testProfile, name: undefined }, 'jdoe'],
      [
        'a generic label when there is no name at all, so log out stays available',
        { ...testProfile, name: undefined, display_name: undefined },
        'Account'
      ]
    ])('falls back to %s', (_, profile, expected) => {
      const { header } = mountSdgHeader({ profile });

      expect(header.attributes('user-name')).toBe(expected);
    });
  });

  describe('user interaction', () => {
    it('goes to the login page without reloading', async () => {
      const { header } = mountSdgHeader();
      const event = new CustomEvent('sdg-login', { cancelable: true });

      header.element.dispatchEvent(event);

      expect(event.defaultPrevented).toBe(true);
      expect(mockRouter.push).toHaveBeenCalledTimes(1);
      expect(mockRouter.push).toHaveBeenCalledWith({ name: RouteName.OIDC_LOGIN });
    });

    it('goes to the logout route', () => {
      const { header } = mountSdgHeader({ profile: testProfile });

      header.element.dispatchEvent(new CustomEvent('sdg-logout'));

      expect(mockRouter.push).toHaveBeenCalledTimes(1);
      expect(mockRouter.push).toHaveBeenCalledWith({ name: RouteName.OIDC_LOGOUT });
    });
  });
});
