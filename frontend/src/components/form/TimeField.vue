<script setup lang="ts">
import { useField } from 'vee-validate';

import BcdsTimeField from '@/components/bcds/TimeField.vue';
import { useFieldDefaults } from '@/composables/useSchemaForm';

// Props
const {
  description = undefined,
  disabled = false,
  granularity = 'minute',
  label = undefined,
  name,
  readonly = undefined,
  required = undefined
} = defineProps<{
  description?: string;
  disabled?: boolean;
  granularity?: 'hour' | 'minute' | 'second';
  label?: string;
  name: string;
  readonly?: boolean;
  required?: boolean;
}>();

// State
const { isReadonly, isRequired } = useFieldDefaults(
  () => name,
  () => readonly,
  () => required
);
const { errorMessage, handleBlur, value } = useField<string | null | undefined>(() => name);
</script>

<template>
  <BcdsTimeField
    v-model="value"
    :description
    :disabled
    :error-message="errorMessage"
    :granularity
    :label
    :name
    :readonly="isReadonly"
    :required="isRequired"
    @blur="handleBlur"
  />
</template>
