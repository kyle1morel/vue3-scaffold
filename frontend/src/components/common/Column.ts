import { defineComponent, getCurrentInstance, inject, onBeforeUnmount, onMounted } from 'vue';

import { DATA_TABLE } from './DataTable.vue';

import type { PropType, SlotsType } from 'vue';

/**
 * A DataTable column. It renders only an empty placeholder; the table draws it from what it registers.
 */
export default defineComponent({
  props: {
    // The side a frozen column sticks to
    alignFrozen: { type: String as PropType<'left' | 'right'>, default: 'left' },
    // The row field the cell shows, unless the body slot renders it; dots reach into nested values
    field: { type: String, default: undefined },
    // Stays in view while the table scrolls sideways
    frozen: { type: Boolean, default: false },
    header: { type: String, required: true },
    sortable: { type: Boolean, default: false },
    // The row field the column sorts by, when it isn't the field it shows
    sortField: { type: String, default: undefined }
  },
  // A column can't know its table's row type, so the row is untyped.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  slots: Object as SlotsType<{ body?: (props: { data: any }) => unknown }>,
  setup(props, { slots }) {
    const table = inject(DATA_TABLE);
    const instance = getCurrentInstance();
    const column = {
      get alignFrozen() {
        return props.alignFrozen;
      },
      get body() {
        return slots.body;
      },
      get field() {
        return props.field;
      },
      get frozen() {
        return props.frozen;
      },
      get header() {
        return props.header;
      },
      get sortable() {
        return props.sortable;
      },
      get sortField() {
        return props.sortField ?? props.field;
      },
      get placeholder() {
        return instance?.subTree.el as Node;
      }
    };

    // Registers once mounted, so the table can order it by its placeholder's place in the page
    onMounted(() => table?.register(column));
    onBeforeUnmount(() => table?.unregister(column));

    return () => null;
  }
});
