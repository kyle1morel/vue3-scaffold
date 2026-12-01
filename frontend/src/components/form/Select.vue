<script setup lang="ts">
import { useField } from 'vee-validate';

import BcdsSelect from '@/components/bcds/Select.vue';
import { useFieldDefaults } from '@/composables/useSchemaForm';

import type { SelectItemProps, SelectSectionProps } from '@/components/bcds';

// Props
const {
  description = undefined,
  disabled = false,
  items = undefined,
  label = undefined,
  loading = false,
  name,
  overflow = 'wrap',
  placeholder = undefined,
  readonly = undefined,
  required = undefined,
  sections = undefined,
  selectionMode = 'single',
  size = 'medium'
} = defineProps<{
  description?: string;
  disabled?: boolean;
  items?: SelectItemProps[];
  label?: string;
  loading?: boolean;
  name: string;
  overflow?: 'scroll' | 'wrap';
  placeholder?: string;
  readonly?: boolean;
  required?: boolean;
  sections?: SelectSectionProps[];
  selectionMode?: 'multiple' | 'single';
  size?: 'medium' | 'small';
}>();

// State
const { isReadonly, isRequired } = useFieldDefaults(
  () => name,
  () => readonly,
  () => required
);
const { errorMessage, handleBlur, value } = useField<string | number | (string | number)[] | null>(() => name);
</script>

<template>
  <BcdsSelect
    v-model="value"
    :description
    :disabled
    :error-message="errorMessage"
    :items
    :label
    :loading
    :name
    :overflow
    :placeholder
    :readonly="isReadonly"
    :required="isRequired"
    :sections
    :selection-mode
    :size
    @blur="handleBlur"
  />
</template>
