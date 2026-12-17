import { AppLayout } from '@/components/layout';

import { mountComponent } from '../../../mountComponent';

// Mocks

// Fixtures

// Mount

function mountLayout() {
  const { wrapper } = mountComponent(AppLayout, { stubs: { SdgFooter: true, SdgHeader: true } });

  return { wrapper };
}

// Tests

describe('AppLayout', () => {
  describe('skip link', () => {
    it('comes before the header', () => {
      const { wrapper } = mountLayout();

      expect(wrapper.find('a[href="#main-content"] + sdg-header-stub').exists()).toBe(true);
    });

    it('moves focus to the main content', async () => {
      // The layout's own main isn't in the document, so focus can't land on it
      const main = document.createElement('main');
      main.id = 'main-content';
      main.tabIndex = -1;
      document.body.append(main);
      const { wrapper } = mountLayout();

      await wrapper.find('a[href="#main-content"]').trigger('click');

      expect(document.activeElement).toBe(main);
      main.remove();
    });
  });
});
