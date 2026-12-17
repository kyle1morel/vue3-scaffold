import { IdentityProviderKind } from '@/utils/enums';
import OidcLoginView from '@/views/oidc/OidcLoginView.vue';

import { expectNoAxeViolations } from '../../../expectNoAxeViolations';
import { mockAuthNStore, resetMockAuthNStore } from '../../../mockAuthNStore';
import { mountComponent } from '../../../mountComponent';

import type { IdentityProvider } from '@/types';

// Mocks

vi.mock('@/store/authnStore', () => ({
  default: () => mockAuthNStore,
  useAuthNStore: () => mockAuthNStore
}));

// Fixtures

const testIdpList: IdentityProvider[] = [
  { kind: IdentityProviderKind.BCSC, idp: 'bcsc', username: '' },
  { kind: IdentityProviderKind.BCEID, idp: 'bceidbasic', username: '' },
  { kind: IdentityProviderKind.BCEIDBUSINESS, idp: 'bceidbusiness', username: '' },
  { kind: IdentityProviderKind.AZUREIDIR, idp: 'azureidir', username: '' }
];

const testPublicIdpList = testIdpList.filter(({ kind }) => kind !== IdentityProviderKind.AZUREIDIR);
const testIdirIdpList = testIdpList.filter(({ kind }) => kind === IdentityProviderKind.AZUREIDIR);

// Mount

function mountOidcLoginView({ idpList = testIdpList }: { idpList?: IdentityProvider[] } = {}) {
  const { wrapper } = mountComponent(OidcLoginView, {
    piniaState: { config: { config: { idpList } } }
  });

  return { wrapper };
}

beforeEach(() => {
  resetMockAuthNStore();
});

// Tests

describe('OidcLoginView', () => {
  describe('rendering', () => {
    it('shows every provider when all are configured', () => {
      const { wrapper } = mountOidcLoginView();

      expect(wrapper.findAll('button').map((button) => button.text())).toEqual([
        'Log in with BC Services Card',
        'Log in with Basic BCeID',
        'Log in with Business BCeID',
        'Log in with IDIR - MFA'
      ]);
      expect(wrapper.findAll('a').map((link) => link.text())).toEqual([
        'Set up a BC Services Card account',
        'Get a Basic BCeID',
        'Get a Business BCeID'
      ]);
    });

    it.each([
      [IdentityProviderKind.BCSC, 'Log in with BC Services Card', 'Set up a BC Services Card account'],
      [IdentityProviderKind.BCEID, 'Log in with Basic BCeID', 'Get a Basic BCeID'],
      [IdentityProviderKind.BCEIDBUSINESS, 'Log in with Business BCeID', 'Get a Business BCeID']
    ])(
      'shows only the %s login button and registration link when nothing else is configured',
      (kind, login, register) => {
        const { wrapper } = mountOidcLoginView({ idpList: testIdpList.filter((idp) => idp.kind === kind) });

        expect(wrapper.findAll('button').map((button) => button.text())).toEqual([login]);
        expect(wrapper.findAll('a').map((link) => link.text())).toEqual([register]);
        expect(wrapper.text()).not.toContain('Internal government users');
      }
    );

    it('hides the registration section when only IDIR is configured', () => {
      const { wrapper } = mountOidcLoginView({ idpList: testIdirIdpList });

      expect(wrapper.findAll('button').map((button) => button.text())).toEqual(['Log in with IDIR - MFA']);
      expect(wrapper.findAll('a')).toHaveLength(0);
      expect(wrapper.text()).toContain('Internal government users');
      expect(wrapper.text()).not.toContain('Need an account?');
    });
  });

  describe('user interaction', () => {
    it.each([
      ['bcsc-login-button', 'bcsc'],
      ['bceid-login-button', 'bceidbasic'],
      ['bceid-business-login-button', 'bceidbusiness'],
      ['idir-mfa-login-button', 'azureidir']
    ])('logs in with the matching identity provider when %s is clicked', async (button, idp) => {
      const { wrapper } = mountOidcLoginView();

      await wrapper.find(`[data-test="${button}"]`).trigger('click');

      expect(mockAuthNStore.login).toHaveBeenCalledTimes(1);
      expect(mockAuthNStore.login).toHaveBeenCalledWith(idp);
    });
  });

  describe('accessibility', () => {
    it.each([
      ['every provider', testIdpList],
      ['only public providers', testPublicIdpList],
      ['only IDIR', testIdirIdpList]
    ])('has no axe violations with %s configured', async (_, idpList) => {
      const { wrapper } = mountOidcLoginView({ idpList });

      await expectNoAxeViolations(wrapper.element);
    });
  });
});
