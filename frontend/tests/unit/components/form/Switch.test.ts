import { flushPromises } from '@vue/test-utils';

import Switch from '@/components/form/Switch.vue';

import { mountWithFormContext } from '../../../mountWithFormContext';

// Mocks

// Fixtures

const testName = 'updates';

// Mount

function mountSwitch(componentProps: Record<string, unknown> = {}) {
  const { wrapper, form } = mountWithFormContext(Switch, {
    componentProps: { name: testName, label: 'Email me updates', ...componentProps }
  });

  return { wrapper, form, input: wrapper.find('[role="switch"]') };
}

// Tests

describe('Switch', () => {
  describe('rendering', () => {
    it('links the label to the switch and marks it as required', () => {
      const { wrapper, input } = mountSwitch({ required: true });
      const label = wrapper.find(`label[for="${input.attributes('id')}"]`);

      expect(label.text()).toContain('Email me updates');
      expect(label.text()).toContain('(required)');
      expect(input.attributes('aria-required')).toBe('true');
    });

    it('describes the switch with its error', async () => {
      const { wrapper, form, input } = mountSwitch();

      form.setFieldError(testName, 'Choose whether to get updates');
      await flushPromises();

      expect(input.attributes('aria-invalid')).toBe('true');
      expect(wrapper.find(`[id="${input.attributes('aria-describedby')}"]`).text()).toBe(
        'Choose whether to get updates'
      );
    });
  });

  describe('user interaction', () => {
    it('sets the field to true when switched on', async () => {
      const { form, input } = mountSwitch();

      await input.trigger('click');

      expect(form.values[testName]).toBe(true);
      expect(input.attributes('aria-checked')).toBe('true');
    });

    it('ignores clicks when read only', async () => {
      const { form, input } = mountSwitch({ readonly: true });

      await input.trigger('click');

      expect(input.attributes('aria-readonly')).toBe('true');
      expect(form.values[testName]).toBeUndefined();
    });

    it('marks the field as touched when it loses focus', async () => {
      const { form, input } = mountSwitch();

      await input.trigger('blur');

      expect(form.meta.value.touched).toBe(true);
    });
  });
});
