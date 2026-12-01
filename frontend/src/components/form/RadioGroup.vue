<script setup lang="ts">
import { useField } from 'vee-validate';

import BcdsRadioGroup from '@/components/bcds/RadioGroup.vue';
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
  options: readonly ({ label: string | number; value: string | number } | string)[];
  readonly?: boolean;
  required?: boolean;
}>();

// State
const { isReadonly, isRequired } = useFieldDefaults(
  () => name,
  () => readonly,
  () => required
);
const { errorMessage, handleBlur, value } = useField<string | number | undefined>(() => name);
</script>

<template>
  <BcdsRadioGroup
    v-model="value"
    :description
    :disabled
    :error-message="errorMessage"
    :label
    :name
    :options
    :readonly="isReadonly"
    :required="isRequired"
    @blur="handleBlur"
  />
</template>
