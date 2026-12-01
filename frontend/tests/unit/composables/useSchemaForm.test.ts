import { defineComponent, h } from 'vue';
import { z } from 'zod';

import { TextField } from '@/components/form';
import { useSchemaForm } from '@/composables/useSchemaForm';

import { mountComponent } from '../../mountComponent';

// Mocks

// Fixtures

const testSchema = z.object({
  name: z.string().min(1),
  nickname: z.string().nullish()
});

// Mount

function mountForm(readonly = false, fieldProps: Record<string, unknown> = {}) {
  const { wrapper } = mountComponent(
    defineComponent({
      setup() {
        useSchemaForm(testSchema, { readonly });
        return () => [
          h(TextField, { label: 'Name', name: 'name', ...fieldProps }),
          h(TextField, { label: 'Nickname', name: 'nickname' })
        ];
      }
    })
  );

  return { name: wrapper.find('input[name="name"]'), nickname: wrapper.find('input[name="nickname"]') };
}

// Tests

describe('useSchemaForm', () => {
  it('marks a field required when its schema rejects it being empty', () => {
    const { name, nickname } = mountForm();

    expect(name.attributes('aria-required')).toBe('true');
    expect(nickname.attributes('aria-required')).toBeUndefined();
  });

  it('makes every field read only when the form is', () => {
    const { name, nickname } = mountForm(true);

    expect(name.attributes('readonly')).toBeDefined();
    expect(nickname.attributes('readonly')).toBeDefined();
  });

  it('lets the field props win over the form', () => {
    const { name } = mountForm(true, { readonly: false, required: false });

    expect(name.attributes('readonly')).toBeUndefined();
    expect(name.attributes('aria-required')).toBeUndefined();
  });
});
