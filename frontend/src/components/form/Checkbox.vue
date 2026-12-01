<script setup lang="ts">
import { useField } from 'vee-validate';

import BcdsCheckbox from '@/components/bcds/Checkbox.vue';
import { useFieldDefaults } from '@/composables/useSchemaForm';

// Props
const {
  description = undefined,
  disabled = false,
  label = undefined,
  name,
  readonly = undefined,
  required = undefined
} = defineProps<{
  description?: string;
  disabled?: boolean;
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
const { errorMessage, handleBlur, value } = useField<boolean | undefined>(() => name);
</script>

<template>
  <BcdsCheckbox
    v-model="value"
    :description
    :disabled
    :error-message="errorMessage"
    :label
    :name
    :readonly="isReadonly"
    :required="isRequired"
    @blur="handleBlur"
  />
</template>
