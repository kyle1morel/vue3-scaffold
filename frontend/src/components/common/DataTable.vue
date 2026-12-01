<script lang="ts">
import type { InjectionKey } from 'vue';

export interface ColumnDefinition {
  alignFrozen: 'left' | 'right';
  body?: (props: { data: Record<string, unknown> }) => unknown;
  field?: string;
  frozen: boolean;
  header: string;
  placeholder: Node;
  sortable: boolean;
  sortField?: string;
}

export type SortOrder = 1 | -1 | null;

// Each Column child registers itself here.
export const DATA_TABLE: InjectionKey<{
  register: (column: ColumnDefinition) => void;
  unregister: (column: ColumnDefinition) => void;
}> = Symbol('DataTable');
</script>

<script setup lang="ts" generic="T extends Record<string, unknown>">
import { computed, onBeforeUnmount, onMounted, provide, ref, shallowReactive, useId, useTemplateRef, watch } from 'vue';
import { useI18n } from 'vue-i18n';

import { ProgressCircle } from '@/components/bcds';

import DataTablePager from './DataTablePager.vue';

// Props
const {
  filter = '',
  filterFields = undefined,
  label,
  lazy = false,
  loading = false,
  pageSizeOptions = [10, 25, 50],
  paginator = false,
  rowKey,
  rows,
  selectionMode = undefined,
  total = undefined
} = defineProps<{
  // Shows only rows where one of the filter fields contains this text, ignoring case; lazy tables filter themselves.
  filter?: string;
  // Dotted paths, like column fields; without them, the columns' own fields
  filterFields?: string[];
  // Names the table's scroll region for screen readers
  label: string;
  // The caller pages the rows itself, loading each page into rows, rather than the table paging them.
  lazy?: boolean;
  loading?: boolean;
  pageSizeOptions?: number[];
  paginator?: boolean;
  rowKey: keyof T;
  rows: T[];
  // Adds a radio button column, and lets a click on a row select it, or clear it when already selected.
  selectionMode?: 'single';
  // Rows across every page when lazy; otherwise the table counts them.
  total?: number;
}>();

// 1-based, as the API counts pages
const page = defineModel<number>('page', { default: 1 });
const pageSize = defineModel<number>('pageSize', { default: 10 });
// The sorted column's sort field, ascending (1), descending (-1) or unsorted (null)
const sortField = defineModel<string>('sortField');
const sortOrder = defineModel<SortOrder>('sortOrder', { default: null });
// Matched to rows by rowKey, so it survives the rows being reloaded
const selection = defineModel<T | null>('selection', { default: null });

// Emits
// After the user moves to another page, page size or sort, once the models hold it.
const emit = defineEmits<{
  page: [event: { page: number; pageSize: number }];
  sort: [event: { page: number; pageSize: number; sortField?: string; sortOrder: SortOrder }];
}>();

// The default slot holds the Column children, which render nothing themselves.
defineSlots<{ default(): unknown; empty?(): unknown; header?(): unknown; loading?(): unknown }>();

// Composables
const { locale, t } = useI18n();

// State
const registered = shallowReactive<ColumnDefinition[]>([]);

provide(DATA_TABLE, {
  register: (column) => registered.push(column),
  unregister: (column) => registered.splice(registered.indexOf(column), 1)
});

const id = useId();
const scroller = useTemplateRef('scroller');
const tableElement = useTemplateRef('table');
// Each frozen column's distance from its side, by column index
const frozenOffsets = ref<number[]>([]);
const overflowing = ref(false);

// Columns register as they mount, so one shown later by a v-if would otherwise end up last.
const columns = computed(() =>
  registered.toSorted((a, b) =>
    a.placeholder.compareDocumentPosition(b.placeholder) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
  )
);

const filteredRows = computed(() => {
  const text = filter.trim().toLocaleLowerCase();
  if (lazy || !text) return rows;
  const fields = filterFields ?? columns.value.flatMap((column) => column.field ?? []);
  return rows.filter((row) =>
    fields.some((field) =>
      String(valueAt(row, field) ?? '')
        .toLocaleLowerCase()
        .includes(text)
    )
  );
});

// Numbers inside text, like "Unit 10", sort by their value.
const collator = computed(() => new Intl.Collator(locale.value, { numeric: true }));

const sortedRows = computed(() => {
  const field = sortField.value;
  const order = sortOrder.value;
  if (lazy || !field || !order) return filteredRows.value;
  return filteredRows.value.toSorted((a, b) => compareValues(valueAt(a, field), valueAt(b, field), order));
});

const rowCount = computed(() => (lazy ? (total ?? rows.length) : filteredRows.value.length));

const pageRows = computed(() =>
  lazy || !paginator
    ? sortedRows.value
    : sortedRows.value.slice((page.value - 1) * pageSize.value, page.value * pageSize.value)
);

// A new filter starts from the first page of its matches.
watch(
  () => filter,
  () => {
    if (!lazy) page.value = 1;
  }
);

// Rows removed from the end can leave the page past the last one, so this moves back to it.
watch([rowCount, pageSize], () => {
  const lastPage = Math.max(1, Math.ceil(rowCount.value / pageSize.value));
  if (!lazy && page.value > lastPage) page.value = lastPage;
});

// Row selection stays in view alongside any columns frozen to the left.
const frozenSelection = computed(
  () => !!selectionMode && columns.value.some((column) => column.frozen && column.alignFrozen === 'left')
);

// A table wider than its region can only be scrolled by keyboard once the region takes focus.
let resizeObserver: ResizeObserver | undefined;

onMounted(() => {
  const region = scroller.value!;
  resizeObserver = new ResizeObserver(() => {
    overflowing.value = region.scrollWidth > region.clientWidth;
    measureFrozen();
  });
  resizeObserver.observe(region);
  resizeObserver.observe(tableElement.value!);
});

// New rows or columns can change the column widths without changing the table's.
watch([columns, pageRows], () => measureFrozen(), { flush: 'post' });

onBeforeUnmount(() => resizeObserver?.disconnect());

// Actions
// A column's body slot, or else its field's value
const Cell = ({ column, row }: { column: ColumnDefinition; row: T }) =>
  column.body ? column.body({ data: row }) : String(valueAt(row, column.field) ?? '');

// Follows a dotted path such as "contact.0.firstName", giving undefined if any step is missing
function valueAt(row: T, path = '') {
  return path.split('.').reduce<unknown>((value, key) => (value as Record<string, unknown> | undefined)?.[key], row);
}

// Empty values go last whichever way the column sorts.
function compareValues(a: unknown, b: unknown, order: 1 | -1) {
  const aEmpty = a == null || a === '';
  const bEmpty = b == null || b === '';
  if (aEmpty || bEmpty) return Number(aEmpty) - Number(bEmpty);
  if (typeof a === 'number' && typeof b === 'number') return (a - b) * order;
  if (a instanceof Date && b instanceof Date) return (a.getTime() - b.getTime()) * order;
  return collator.value.compare(String(a), String(b)) * order;
}

function columnOrder(column: ColumnDefinition): SortOrder {
  return column.sortField === sortField.value ? sortOrder.value : null;
}

// Only the sorted column's header says so, as ARIA asks.
function ariaSort(column: ColumnDefinition) {
  const order = columnOrder(column);
  if (order) return order === 1 ? 'ascending' : 'descending';
}

function sortIcon(column: ColumnDefinition) {
  const order = columnOrder(column);
  if (order) return order === 1 ? 'fa-solid fa-sort-up' : 'fa-solid fa-sort-down';
  return 'fa-solid fa-sort';
}

// Each press moves the column from unsorted to ascending, descending, then back to unsorted.
function sortBy(column: ColumnDefinition) {
  const current = columnOrder(column);
  const order: SortOrder = current === null ? 1 : current === 1 ? -1 : null;
  sortField.value = order ? column.sortField : undefined;
  sortOrder.value = order;
  page.value = 1;
  emit('sort', { page: 1, pageSize: pageSize.value, sortField: sortField.value, sortOrder: order });
}

// Each frozen column sits past the frozen columns before it on its side.
function measureFrozen() {
  if (!columns.value.some((column) => column.frozen)) return;
  const widths = [...(tableElement.value?.querySelectorAll('thead th') ?? [])].map(
    (cell) => (cell as HTMLElement).offsetWidth
  );
  const selectionWidth = selectionMode ? widths.shift()! : 0;
  const offsets: number[] = [];
  const sides = { left: frozenSelection.value ? selectionWidth : 0, right: 0 };
  const place = (index: number, side: 'left' | 'right') => {
    const column = columns.value[index]!;
    if (!column.frozen || column.alignFrozen !== side) return;
    offsets[index] = sides[side];
    sides[side] += widths[index] ?? 0;
  };
  columns.value.forEach((_, index) => place(index, 'left'));
  columns.value.forEach((_, index) => place(columns.value.length - 1 - index, 'right'));
  frozenOffsets.value = offsets;
}

function frozenStyle(column: ColumnDefinition, index: number) {
  if (column.frozen) return { [column.alignFrozen]: `${frozenOffsets.value[index] ?? 0}px` };
}

// Frozen cells cover what scrolls under them, so they take the page's background, or the selected row's.
function frozenClass(frozen: boolean, row?: T) {
  if (!frozen) return undefined;
  const background =
    row && isSelected(row)
      ? 'bg-[var(--surface-color-background-light-blue)]'
      : 'bg-[var(--surface-color-background-light-gray)]';
  return `sticky z-[1] ${background}`;
}

function isSelected(row: T) {
  return !!selection.value && selection.value[rowKey] === row[rowKey];
}

// Controls inside a row keep their clicks to themselves; the row's own radio button counts as the row.
function toggleRow(row: T, event: MouseEvent) {
  const control = 'a, button, input:not([data-row-select]), label, select, textarea, [role="button"], [role="link"]';
  if (!selectionMode || (event.target as Element).closest(control)) return;
  selection.value = isSelected(row) ? null : row;
}

function setPage(value: number) {
  page.value = value;
  emit('page', { page: page.value, pageSize: pageSize.value });
}

function setPageSize(size: number) {
  pageSize.value = size;
  setPage(1);
}
</script>

<template>
  <div class="flex flex-col gap-4">
    <slot />
    <slot name="header" />
    <!-- Wide tables scroll sideways on narrow screens instead of widening the page. -->
    <div
      ref="scroller"
      :aria-label="label"
      class="relative overflow-x-auto"
      role="region"
      :tabindex="overflowing ? 0 : undefined"
    >
      <table
        ref="table"
        :aria-busy="loading || undefined"
        class="w-full border-collapse"
      >
        <thead>
          <tr>
            <th
              v-if="selectionMode"
              :class="[frozenClass(frozenSelection), 'left-0 border-b-2 border-[var(--surface-color-border-dark)] p-2']"
              scope="col"
            >
              <span class="sr-only">{{ t('components.dataTable.select') }}</span>
            </th>
            <th
              v-for="(column, index) in columns"
              :key="index"
              :aria-sort="ariaSort(column)"
              :class="[
                frozenClass(column.frozen),
                'border-b-2 border-[var(--surface-color-border-dark)] p-2 text-left'
              ]"
              scope="col"
              :style="frozenStyle(column, index)"
            >
              <button
                v-if="column.sortable"
                class="inline-flex cursor-pointer items-center gap-2"
                type="button"
                @click="sortBy(column)"
              >
                {{ column.header }}
                <font-awesome-icon :icon="sortIcon(column)" />
              </button>
              <template v-else>{{ column.header }}</template>
            </th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="(row, rowIndex) in pageRows"
            :key="String(row[rowKey])"
            :class="{
              'cursor-pointer': selectionMode,
              'bg-[var(--surface-color-background-light-blue)]': isSelected(row)
            }"
            @click="toggleRow(row, $event)"
          >
            <td
              v-if="selectionMode"
              :class="[
                frozenClass(frozenSelection, row),
                'left-0 border-b border-[var(--surface-color-border-default)] p-2'
              ]"
            >
              <!-- Named by the row's first cell -->
              <input
                :aria-labelledby="`${id}-${rowIndex}`"
                :checked="isSelected(row)"
                data-row-select
                :name="id"
                type="radio"
              />
            </td>
            <td
              v-for="(column, index) in columns"
              :id="index === 0 ? `${id}-${rowIndex}` : undefined"
              :key="index"
              :class="[frozenClass(column.frozen, row), 'border-b border-[var(--surface-color-border-default)] p-2']"
              :style="frozenStyle(column, index)"
            >
              <Cell
                :column
                :row
              />
            </td>
          </tr>
          <tr v-if="!loading && !pageRows.length">
            <td
              class="p-2"
              :colspan="columns.length + (selectionMode ? 1 : 0)"
            >
              <slot name="empty" />
            </td>
          </tr>
        </tbody>
      </table>
      <div
        v-if="loading"
        class="absolute inset-0 z-[2] flex items-center justify-center"
      >
        <slot name="loading">
          <ProgressCircle
            :aria-label="t('ui.loading')"
            indeterminate
          />
        </slot>
      </div>
    </div>

    <DataTablePager
      v-if="paginator"
      :page
      :page-size
      :page-size-options
      :total="rowCount"
      @page="setPage"
      @page-size="setPageSize"
    />
  </div>
</template>
