<script setup lang="ts">
import { useField } from 'vee-validate';

import BcdsTextArea from '@/components/bcds/TextArea.vue';
import { useFieldDefaults } from '@/composables/useSchemaForm';

// Props
const {
  description = undefined,
  disabled = false,
  label = undefined,
  name,
  placeholder = undefined,
  readonly = undefined,
  required = undefined,
  rows = 5
} = defineProps<{
  description?: string;
  disabled?: boolean;
  label?: string;
  name: string;
  placeholder?: string;
  readonly?: boolean;
  required?: boolean;
  rows?: number;
}>();

// State
const { isReadonly, isRequired } = useFieldDefaults(
  () => name,
  () => readonly,
  () => required
);
const { errorMessage, handleBlur, value } = useField<string | undefined>(() => name);
</script>

<template>
  <BcdsTextArea
    v-model="value"
    :description
    :disabled
    :error-message="errorMessage"
    :label
    :name
    :placeholder
    :readonly="isReadonly"
    :required="isRequired"
    :rows
    @blur="handleBlur"
  />
</template>
