import { flushPromises } from '@vue/test-utils';

import CheckboxGroup from '@/components/form/CheckboxGroup.vue';

import { mountWithFormContext } from '../../../mountWithFormContext';

// Mocks

// Fixtures

const testName = 'topics';
const testOptions = [
  { label: 'News', value: 'news' },
  { label: 'Events', value: 'events' }
];

// Mount

function mountCheckboxGroup(componentProps: Record<string, unknown> = {}, formProps: Record<string, unknown> = {}) {
  const { wrapper, form } = mountWithFormContext(CheckboxGroup, {
    componentProps: { name: testName, label: 'Topics', options: testOptions, ...componentProps },
    formProps
  });

  return { wrapper, form, group: wrapper.find('[role="group"]'), boxes: wrapper.findAll('[role="checkbox"]') };
}

// Tests

describe('CheckboxGroup', () => {
  describe('rendering', () => {
    it('names the group with its label', () => {
      const { wrapper, group } = mountCheckboxGroup({ required: true });
      const label = wrapper.find(`[id="${group.attributes('aria-labelledby')}"]`);

      expect(label.text()).toContain('Topics');
      expect(label.text()).toContain('(required)');
    });

    it('describes the group with its error', async () => {
      const { wrapper, form, group, boxes } = mountCheckboxGroup();

      form.setFieldError(testName, 'Choose a topic');
      await flushPromises();

      expect(wrapper.find(`[id="${group.attributes('aria-describedby')}"]`).text()).toBe('Choose a topic');
      expect(boxes.map((box) => box.attributes('aria-invalid'))).toEqual(['true', 'true']);
    });
  });

  describe('user interaction', () => {
    it('adds each ticked option to the field', async () => {
      const { form, boxes } = mountCheckboxGroup();

      await boxes[1]!.trigger('click');
      await boxes[0]!.trigger('click');

      expect(form.values[testName]).toEqual(['events', 'news']);
    });

    it('removes an unticked option', async () => {
      const { form, boxes } = mountCheckboxGroup({}, { initialValues: { [testName]: ['news', 'events'] } });
      expect(boxes.map((box) => box.attributes('aria-checked'))).toEqual(['true', 'true']);

      await boxes[0]!.trigger('click');

      expect(form.values[testName]).toEqual(['events']);
      expect(boxes.map((box) => box.attributes('aria-checked'))).toEqual(['false', 'true']);
    });

    it('marks the field as touched when focus leaves it', async () => {
      const { form, boxes } = mountCheckboxGroup();

      await boxes[0]!.trigger('focusout');

      expect(form.meta.value.touched).toBe(true);
    });
  });
});
