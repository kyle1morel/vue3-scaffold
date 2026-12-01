<script setup lang="ts">
import { useField } from 'vee-validate';

import BcdsCheckboxGroup from '@/components/bcds/CheckboxGroup.vue';
import { useFieldDefaults } from '@/composables/useSchemaForm';

// Props
const {
  description = undefined,
  disabled = false,
  label = undefined,
  name,
  options,
  readonly = undefined,
  required = undefined
} = defineProps<{
  description?: string;
  disabled?: boolean;
  label?: string;
  name: string;
  options: readonly ({ description?: string; label: string | number; value: string | number } | string)[];
  readonly?: boolean;
  required?: boolean;
}>();

// State
const { isReadonly, isRequired } = useFieldDefaults(
  () => name,
  () => readonly,
  () => required
);
const { errorMessage, handleBlur, value } = useField<(string | number)[] | undefined>(() => name);
</script>

<template>
  <!-- Focus moving out of any box counts as leaving the field. -->
  <BcdsCheckboxGroup
    :description
    :disabled
    :error-message="errorMessage"
    :label
    :model-value="value ?? []"
    :name
    :options
    :readonly="isReadonly"
    :required="isRequired"
    @focusout="handleBlur"
    @update:model-value="(selected) => (value = selected)"
  />
</template>
