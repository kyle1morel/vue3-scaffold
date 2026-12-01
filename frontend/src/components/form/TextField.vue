<script setup lang="ts">
import { useField } from 'vee-validate';

import BcdsTextField from '@/components/bcds/TextField.vue';
import { useFieldDefaults } from '@/composables/useSchemaForm';

// Props
const {
  description = undefined,
  disabled = false,
  label = undefined,
  name,
  placeholder = undefined,
  readonly = undefined,
  required = undefined
} = defineProps<{
  description?: string;
  disabled?: boolean;
  label?: string;
  name: string;
  placeholder?: string;
  readonly?: boolean;
  required?: boolean;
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
  <BcdsTextField
    v-model="value"
    :description
    :disabled
    :error-message="errorMessage"
    :label
    :name
    :placeholder
    :readonly="isReadonly"
    :required="isRequired"
    @blur="handleBlur"
  />
</template>
