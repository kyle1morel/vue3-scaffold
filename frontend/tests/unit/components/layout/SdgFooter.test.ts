import SdgFooter from '@/components/layout/SdgFooter.vue';

import { mountComponent } from '../../../mountComponent';

// Mocks

// Fixtures

// Mount

function mountSdgFooter() {
  const { wrapper } = mountComponent(SdgFooter);

  return { wrapper };
}

// Tests

describe('SdgFooter', () => {
  describe('rendering', () => {
    it('puts every link in the links slot', () => {
      const { wrapper } = mountSdgFooter();

      // The footer shows only the links in its slot
      expect(wrapper.findAll('a[slot="links"]').length).toBeGreaterThan(0);
      expect(wrapper.findAll('a:not([slot="links"])')).toHaveLength(0);
    });
  });
});
