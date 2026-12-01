import { flushPromises } from '@vue/test-utils';

import TimeField from '@/components/form/TimeField.vue';

import { mountWithFormContext } from '../../../mountWithFormContext';

// Mocks

// Fixtures

const testName = 'callTime';

// Mount

function mountTimeField(componentProps: Record<string, unknown> = {}, formProps: Record<string, unknown> = {}) {
  const { wrapper, form } = mountWithFormContext(TimeField, {
    componentProps: { name: testName, label: 'Best time to call', ...componentProps },
    formProps
  });

  return {
    wrapper,
    form,
    field: wrapper.find('[aria-labelledby]'),
    segments: wrapper.findAll('.bcds-time-field-segment')
  };
}

// Tests

describe('TimeField', () => {
  describe('rendering', () => {
    it('names the segments with the label and marks the field as required', () => {
      const { wrapper, field } = mountTimeField({ required: true });
      const label = wrapper.find(`[id="${field.attributes('aria-labelledby')}"]`);

      expect(label.text()).toContain('Best time to call');
      expect(label.text()).toContain('(required)');
    });

    it('describes the field with its error', async () => {
      const { wrapper, form, field } = mountTimeField();

      form.setFieldError(testName, 'Enter a time');
      await flushPromises();

      expect(field.attributes('aria-invalid')).toBe('true');
      expect(wrapper.find(`[id="${field.attributes('aria-describedby')}"]`).text()).toBe('Enter a time');
    });

    it('shows the field value', () => {
      const { segments } = mountTimeField({}, { initialValues: { [testName]: '14:05' } });

      expect(segments.map((segment) => segment.text())).toEqual(['2', '05', 'PM']);
    });
  });

  describe('user interaction', () => {
    it('sets the field to the changed time', async () => {
      const { form, segments } = mountTimeField({}, { initialValues: { [testName]: '09:30' } });

      await segments[0]!.trigger('keydown', { key: 'ArrowUp' });

      expect(form.values[testName]).toBe('10:30');
    });
  });
});
