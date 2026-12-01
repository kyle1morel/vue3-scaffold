<script setup lang="ts">
import {
  PaginationEllipsis,
  PaginationFirst,
  PaginationLast,
  PaginationList,
  PaginationListItem,
  PaginationNext,
  PaginationPrev,
  PaginationRoot
} from 'reka-ui';
import { computed } from 'vue';
import { useI18n } from 'vue-i18n';

import { Button, Select } from '@/components/bcds';

// Props
const { page, pageSize, pageSizeOptions, total } = defineProps<{
  // 1-based
  page: number;
  pageSize: number;
  pageSizeOptions: number[];
  // Rows across every page
  total: number;
}>();

// Emits
const emit = defineEmits<{ page: [page: number]; pageSize: [pageSize: number] }>();

// Composables
const { t } = useI18n();

// State
const pageSizeItems = computed(() => pageSizeOptions.map((size) => ({ id: size, label: String(size) })));

const range = computed(() => ({
  first: (page - 1) * pageSize + 1,
  last: Math.min(page * pageSize, total),
  total
}));
</script>

<template>
  <div class="flex flex-wrap items-end justify-end gap-4">
    <!-- Announced as the page changes -->
    <p
      aria-live="polite"
      class="mr-auto self-center"
    >
      <template v-if="total">{{ t('components.dataTable.range', range) }}</template>
    </p>
    <Select
      :items="pageSizeItems"
      :label="t('components.dataTable.pageSize')"
      :model-value="pageSize"
      size="small"
      @update:model-value="(size) => emit('pageSize', Number(size))"
    />
    <!-- Reka's own labels are English, so each part is given a translated one. -->
    <PaginationRoot
      v-slot="{ page: current }"
      :page
      :aria-label="t('components.dataTable.pagination')"
      :items-per-page="pageSize"
      :sibling-count="1"
      show-edges
      :total
      @update:page="(value) => emit('page', value)"
    >
      <PaginationList
        v-slot="{ items }"
        class="flex items-center gap-1"
      >
        <PaginationFirst
          :aria-label="t('components.dataTable.first')"
          as-child
        >
          <Button
            icon="fa-solid fa-angles-left"
            icon-only
            :label="t('components.dataTable.first')"
            size="small"
            variant="tertiary"
          />
        </PaginationFirst>
        <PaginationPrev
          :aria-label="t('components.dataTable.previous')"
          as-child
        >
          <Button
            icon="fa-solid fa-chevron-left"
            icon-only
            :label="t('components.dataTable.previous')"
            size="small"
            variant="tertiary"
          />
        </PaginationPrev>
        <template
          v-for="(item, index) in items"
          :key="index"
        >
          <PaginationListItem
            v-if="item.type === 'page'"
            :aria-label="t('components.dataTable.pageLink', { page: item.value })"
            as-child
            :value="item.value"
          >
            <Button
              :label="String(item.value)"
              size="small"
              :variant="item.value === current ? 'primary' : 'tertiary'"
            />
          </PaginationListItem>
          <PaginationEllipsis
            v-else
            aria-hidden="true"
            class="px-2"
          />
        </template>
        <PaginationNext
          :aria-label="t('components.dataTable.next')"
          as-child
        >
          <Button
            icon="fa-solid fa-chevron-right"
            icon-only
            :label="t('components.dataTable.next')"
            size="small"
            variant="tertiary"
          />
        </PaginationNext>
        <PaginationLast
          :aria-label="t('components.dataTable.last')"
          as-child
        >
          <Button
            icon="fa-solid fa-angles-right"
            icon-only
            :label="t('components.dataTable.last')"
            size="small"
            variant="tertiary"
          />
        </PaginationLast>
      </PaginationList>
    </PaginationRoot>
  </div>
</template>
