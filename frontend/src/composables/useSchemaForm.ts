import { useForm } from 'vee-validate';
import { computed, inject, provide, toValue } from 'vue';

import { toTypedSchema } from '@/utils/zodSchema';

import type { FormOptions } from 'vee-validate';
import type { InjectionKey, MaybeRefOrGetter } from 'vue';
import type { z } from 'zod';

const FIELD_DEFAULTS: InjectionKey<{ readonly: () => boolean; required: (name: string) => boolean }> =
  Symbol('FieldDefaults');

/**
 * Sets up a vee-validate form from a zod object schema, and lets the form's fields read from it whether they're
 * required and read only.
 * @param schema - The zod object schema that validates the form.
 * @param options - The form's initial values, and whether every field is read only.
 * @returns The vee-validate form.
 */
export function useSchemaForm<T extends z.ZodObject>(
  schema: T,
  {
    readonly = false,
    ...options
  }: Omit<FormOptions<z.input<T>, z.output<T>>, 'validationSchema'> & { readonly?: MaybeRefOrGetter<boolean> } = {}
) {
  provide(FIELD_DEFAULTS, {
    readonly: () => toValue(readonly),
    // Required when the field's own schema rejects it being left empty
    required: (name) => {
      const field = schema.shape[name] as z.ZodType | undefined;
      return !!field && !field.safeParse(undefined).success;
    }
  });

  return useForm({ ...options, validationSchema: toTypedSchema(schema) });
}

/**
 * Works out whether a form field is required and read only: from its own props when given, or else from its form.
 * @param name - The field's name in the form.
 * @param readonly - The field's readonly prop.
 * @param required - The field's required prop.
 * @returns Whether the field is read only and required.
 */
export function useFieldDefaults(
  name: MaybeRefOrGetter<string>,
  readonly: MaybeRefOrGetter<boolean | undefined>,
  required: MaybeRefOrGetter<boolean | undefined>
) {
  const defaults = inject(FIELD_DEFAULTS, null);

  return {
    isReadonly: computed(() => toValue(readonly) ?? defaults?.readonly() ?? false),
    isRequired: computed(() => toValue(required) ?? defaults?.required(toValue(name)) ?? false)
  };
}
