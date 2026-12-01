import { flushPromises } from '@vue/test-utils';
import { defineComponent, h, nextTick, reactive, ref } from 'vue';

import { Select } from '@/components/bcds';
import Column from '@/components/common/Column';
import DataTable from '@/components/common/DataTable.vue';

import { expectNoAxeViolations } from '../../../expectNoAxeViolations';
import { mountComponent } from '../../../mountComponent';

import type { MockInstance } from 'vitest';
import type { Component } from 'vue';

// Mocks

// Fixtures

const testRows = [
  { id: 'a', name: 'Ann', city: 'Victoria' },
  { id: 'b', name: 'Bob', city: 'Nanaimo' }
];

const manyRows = Array.from({ length: 45 }, (_, index) => ({
  id: String(index + 1),
  name: `Name ${index + 1}`,
  city: ''
}));

// Mount

// mountComponent takes no slots, so a parent renders the table with its columns. Changing the returned props
// re-renders it.
async function mountDataTable(
  initialProps: Record<string, unknown> = {},
  {
    cityBody,
    empty,
    header,
    loading,
    sortable = false
  }: {
    cityBody?: (scope: { data: { city: string } }) => unknown;
    empty?: string;
    header?: string;
    loading?: string;
    sortable?: boolean;
  } = {}
) {
  const props = reactive<Record<string, unknown>>({
    label: 'People',
    lazy: true,
    paginator: true,
    rowKey: 'id',
    rows: testRows,
    total: 2,
    ...initialProps
  });
  const Parent = defineComponent(
    () => () =>
      h(
        DataTable as Component,
        { ...props },
        {
          default: () => [
            h(Column, { field: 'name', header: 'Name', sortable }),
            h(Column, { field: 'city', header: 'City', sortable }, cityBody ? { body: cityBody } : undefined)
          ],
          empty: () => empty,
          ...(header && { header: () => header }),
          ...(loading && { loading: () => loading })
        }
      )
  );
  const { wrapper } = mountComponent(Parent);
  // The columns register as they mount, after the table's first render.
  await nextTick();
  const table = wrapper.findComponent({ name: 'DataTable' });
  const button = (label: string) => wrapper.find(`button[aria-label="${label}"]`);

  return { wrapper, table, button, props };
}

// Tests

describe('DataTable', () => {
  describe('rendering', () => {
    it('renders a header per column and a row per item', async () => {
      const { wrapper } = await mountDataTable();

      expect(wrapper.findAll('th').map((th) => th.text())).toEqual(['Name', 'City']);
      expect(wrapper.findAll('tbody tr').map((tr) => tr.findAll('td').map((td) => td.text()))).toEqual([
        ['Ann', 'Victoria'],
        ['Bob', 'Nanaimo']
      ]);
    });

    it('keeps a column shown after mount in its template place', async () => {
      const showName = ref(false);
      const Parent = defineComponent(
        () => () =>
          h(
            DataTable as Component,
            { label: 'People', rowKey: 'id', rows: testRows },
            {
              default: () => [
                h(Column, { field: 'id', header: 'Id' }),
                showName.value ? h(Column, { field: 'name', header: 'Name' }) : null,
                h(Column, { field: 'city', header: 'City' })
              ]
            }
          )
      );
      const { wrapper } = mountComponent(Parent);
      await nextTick();

      showName.value = true;
      await flushPromises();

      expect(wrapper.findAll('th').map((th) => th.text())).toEqual(['Id', 'Name', 'City']);
    });

    it('reads a dotted field from nested values, leaving the cell empty when a step is missing', async () => {
      const rows = [
        { id: 'a', activity: { contacts: [{ contact: { firstName: 'Ann' } }] } },
        { id: 'b', activity: { contacts: [] } }
      ];
      const Parent = defineComponent(
        () => () =>
          h(
            DataTable as Component,
            { label: 'Activities', rowKey: 'id', rows },
            { default: () => [h(Column, { field: 'activity.contacts.0.contact.firstName', header: 'Contact' })] }
          )
      );
      const { wrapper } = mountComponent(Parent);
      await nextTick();

      expect(wrapper.findAll('tbody td').map((td) => td.text())).toEqual(['Ann', '']);
    });

    it('renders the body slot in place of the field', async () => {
      const { wrapper } = await mountDataTable({}, { cityBody: ({ data }) => `In ${data.city}` });

      expect(wrapper.find('tbody td:nth-child(2)').text()).toBe('In Victoria');
    });

    it('shows the empty slot when there are no rows', async () => {
      const { wrapper } = await mountDataTable({ rows: [], total: 0 }, { empty: 'Nothing here' });

      expect(wrapper.find('tbody').text()).toBe('Nothing here');
    });

    it('marks the table busy and hides the empty slot while loading', async () => {
      const { wrapper } = await mountDataTable({ loading: true, rows: [], total: 0 }, { empty: 'Nothing here' });

      expect(wrapper.find('table').attributes('aria-busy')).toBe('true');
      expect(wrapper.find('[role="progressbar"]').exists()).toBe(true);
      expect(wrapper.find('tbody').text()).toBe('');
    });
  });

  describe('slots', () => {
    it('shows the header slot above the table', async () => {
      const { wrapper } = await mountDataTable({}, { header: 'Search here' });

      expect(wrapper.text().indexOf('Search here')).toBeLessThan(wrapper.text().indexOf('Name'));
    });

    it('shows the loading slot in place of the spinner while loading', async () => {
      const { wrapper } = await mountDataTable({ loading: true }, { loading: 'Loading people' });

      expect(wrapper.text()).toContain('Loading people');
      expect(wrapper.find('[role="progressbar"]').exists()).toBe(false);
    });
  });

  describe('filtering', () => {
    it('shows only rows where a column field contains the filter, ignoring case', async () => {
      const { wrapper } = await mountDataTable({ filter: 'NAN', lazy: false });

      expect(wrapper.findAll('tbody tr').map((tr) => tr.find('td').text())).toEqual(['Bob']);
    });

    it('filters on the given fields instead of the columns, including nested ones', async () => {
      const rows = [
        { id: 'a', name: 'Ann', city: 'Victoria', contact: { email: 'ann@example.com' } },
        { id: 'b', name: 'Bob', city: 'Nanaimo', contact: { email: 'bob@example.com' } }
      ];
      const { wrapper } = await mountDataTable({ filter: 'ann@', filterFields: ['contact.email'], lazy: false, rows });

      expect(wrapper.findAll('tbody tr').map((tr) => tr.find('td').text())).toEqual(['Ann']);
    });

    it('counts only matching rows, and goes back to the first page when the filter changes', async () => {
      const { wrapper, table, props } = await mountDataTable({ lazy: false, page: 3, pageSize: 10, rows: manyRows });

      props.filter = 'Name 1';
      await nextTick();

      expect(table.emitted('update:page')).toEqual([[1]]);
      expect(wrapper.find('p[aria-live="polite"]').text()).toBe('1–10 of 11');
    });

    it('leaves the rows alone when lazy', async () => {
      const { wrapper } = await mountDataTable({ filter: 'Nanaimo' });

      expect(wrapper.findAll('tbody tr')).toHaveLength(2);
    });
  });

  describe('sorting', () => {
    const names = (wrapper: Awaited<ReturnType<typeof mountDataTable>>['wrapper']) =>
      wrapper.findAll('tbody tr').map((tr) => tr.find('td').text());

    it('moves a column from ascending to descending to unsorted, marking only the sorted header', async () => {
      const { wrapper } = await mountDataTable({ lazy: false }, { sortable: true });
      const nameButton = () => wrapper.find('th button');

      await nameButton().trigger('click');
      expect(names(wrapper)).toEqual(['Ann', 'Bob']);
      expect(wrapper.findAll('th').map((th) => th.attributes('aria-sort'))).toEqual(['ascending', undefined]);

      await nameButton().trigger('click');
      expect(names(wrapper)).toEqual(['Bob', 'Ann']);
      expect(wrapper.find('th').attributes('aria-sort')).toBe('descending');

      await nameButton().trigger('click');
      expect(names(wrapper)).toEqual(['Ann', 'Bob']);
      expect(wrapper.find('th').attributes('aria-sort')).toBeUndefined();
    });

    it('sorts numbers inside text by value and keeps empty values last either way', async () => {
      const rows = ['Unit 10', '', 'Unit 2'].map((name, index) => ({ id: String(index), name, city: '' }));
      const { wrapper, props } = await mountDataTable(
        { lazy: false, rows, sortField: 'name', sortOrder: 1 },
        { sortable: true }
      );
      expect(names(wrapper)).toEqual(['Unit 2', 'Unit 10', '']);

      props.sortOrder = -1;
      await nextTick();
      expect(names(wrapper)).toEqual(['Unit 10', 'Unit 2', '']);
    });

    it('leaves a lazy table to sort, telling it the sort and the first page', async () => {
      const { wrapper, table } = await mountDataTable({ page: 3, pageSize: 10, total: 50 }, { sortable: true });

      await wrapper.findAll('th button')[1]!.trigger('click');

      expect(names(wrapper)).toEqual(['Ann', 'Bob']);
      expect(table.emitted('sort')).toEqual([[{ page: 1, pageSize: 10, sortField: 'city', sortOrder: 1 }]]);
      expect(table.emitted('update:page')).toEqual([[1]]);
    });
  });

  describe('selection', () => {
    const radios = (wrapper: Awaited<ReturnType<typeof mountDataTable>>['wrapper']) =>
      wrapper.findAll<HTMLInputElement>('input[type="radio"]');

    it('adds a radio button per row, named by the first cell in its row', async () => {
      const { wrapper } = await mountDataTable({ selectionMode: 'single' });

      const names = radios(wrapper).map((radio) => wrapper.find(`#${radio.attributes('aria-labelledby')}`).text());
      expect(names).toEqual(['Ann', 'Bob']);
      expect(wrapper.find('th').text()).toBe('Select');
    });

    it('selects a clicked row, and clears it when clicked again', async () => {
      const { wrapper, table } = await mountDataTable({ selectionMode: 'single' });

      await wrapper.findAll('tbody tr')[1]!.find('td:last-child').trigger('click');
      expect(radios(wrapper).map((radio) => radio.element.checked)).toEqual([false, true]);

      await radios(wrapper)[1]!.trigger('click');
      expect(radios(wrapper).map((radio) => radio.element.checked)).toEqual([false, false]);
      expect(table.emitted('update:selection')).toEqual([[testRows[1]], [null]]);
    });

    it('leaves the selection alone when a control inside a row is clicked', async () => {
      const { wrapper, table } = await mountDataTable(
        { selectionMode: 'single' },
        { cityBody: () => h('button', { type: 'button' }, 'Edit') }
      );

      await wrapper.find('tbody button').trigger('click');

      expect(table.emitted('update:selection')).toBeUndefined();
    });

    it('keeps the selected row selected when the rows are reloaded', async () => {
      const { wrapper, props } = await mountDataTable({ selection: { ...testRows[1] }, selectionMode: 'single' });

      props.rows = testRows.map((row) => ({ ...row }));
      await nextTick();

      expect(radios(wrapper).map((radio) => radio.element.checked)).toEqual([false, true]);
    });

    it('has no axe violations', async () => {
      const { wrapper } = await mountDataTable({ selection: testRows[0], selectionMode: 'single' });

      await expectNoAxeViolations(wrapper.element);
    });
  });

  describe('frozen columns', () => {
    // Every cell measures 100px wide.
    let offsetWidth: MockInstance;

    beforeEach(() => {
      offsetWidth = vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockReturnValue(100);
    });

    afterEach(() => {
      offsetWidth.mockRestore();
    });

    it('sticks each frozen column past the frozen ones before it on its side, with selection on the left', async () => {
      const Parent = defineComponent(
        () => () =>
          h(
            DataTable as Component,
            { label: 'People', rowKey: 'id', rows: testRows, selectionMode: 'single' },
            {
              default: () => [
                h(Column, { field: 'id', frozen: true, header: 'Id' }),
                h(Column, { field: 'name', frozen: true, header: 'Name' }),
                h(Column, { field: 'city', header: 'City' }),
                h(Column, { alignFrozen: 'right', field: 'id', frozen: true, header: 'Actions' })
              ]
            }
          )
      );
      const { wrapper } = mountComponent(Parent);
      await flushPromises();

      const headers = wrapper.findAll('th');
      expect(headers.map((th) => th.classes().includes('sticky'))).toEqual([true, true, true, false, true]);
      expect(headers.map((th) => th.attributes('style'))).toEqual([
        undefined,
        'left: 100px;',
        'left: 200px;',
        undefined,
        'right: 0px;'
      ]);
      expect(wrapper.find('tbody td:nth-child(3)').attributes('style')).toBe('left: 200px;');
    });
  });

  describe('scrolling', () => {
    let resize: () => void;

    beforeEach(() => {
      vi.stubGlobal(
        'ResizeObserver',
        class {
          constructor(callback: () => void) {
            resize = callback;
          }
          observe = vi.fn();
          disconnect = vi.fn();
        }
      );
    });

    afterEach(() => {
      vi.unstubAllGlobals();
    });

    it('names its scroll region, and lets it take focus only while the table is too wide for it', async () => {
      const { wrapper } = await mountDataTable();
      const region = wrapper.find('[role="region"]');
      expect(region.attributes('aria-label')).toBe('People');

      let scrollWidth = 500;
      Object.defineProperties(region.element, { clientWidth: { value: 300 }, scrollWidth: { get: () => scrollWidth } });
      resize();
      await nextTick();
      expect(region.attributes('tabindex')).toBe('0');

      scrollWidth = 300;
      resize();
      await nextTick();
      expect(region.attributes('tabindex')).toBeUndefined();
    });
  });

  describe('paging', () => {
    it('shows no pager without paginator', async () => {
      const { wrapper } = await mountDataTable({ paginator: false });

      expect(wrapper.find('nav').exists()).toBe(false);
    });

    it('numbers the pages near the current one, keeps the first and last, and marks the current page', async () => {
      const { wrapper } = await mountDataTable({ page: 5, pageSize: 10, total: 130 });

      const pages = wrapper.findAll('nav button[aria-label^="Page "]');
      expect(pages.map((page) => page.text())).toEqual(['1', '4', '5', '6', '13']);
      expect(wrapper.find('[aria-current="page"]').attributes('aria-label')).toBe('Page 5');
    });

    it('moves to the page whose number is pressed', async () => {
      const { table, button } = await mountDataTable({ page: 1, pageSize: 10, total: 50 });

      await button('Page 3').trigger('click');

      expect(table.emitted('update:page')).toEqual([[3]]);
    });

    it('disables the first and previous buttons on the first page, and next and last on the last', async () => {
      const { button } = await mountDataTable({ page: 1, pageSize: 10, total: 10 });

      const labels = ['First page', 'Previous page', 'Next page', 'Last page'];
      expect(labels.map((label) => button(label).attributes('disabled'))).toEqual(['', '', '', '']);
    });

    it.each([
      ['First page', 1],
      ['Previous page', 2],
      ['Next page', 4],
      ['Last page', 5]
    ])('moves to the right page with the %s button', async (label, expected) => {
      const { table, button } = await mountDataTable({ page: 3, pageSize: 10, total: 50 });

      await button(label).trigger('click');

      expect(table.emitted('update:page')).toEqual([[expected]]);
      expect(table.emitted('page')).toEqual([[{ page: expected, pageSize: 10 }]]);
    });

    it('goes back to the first page when the page size changes', async () => {
      const { wrapper, table } = await mountDataTable({ page: 3, pageSize: 10, total: 50 });

      wrapper.findComponent(Select).vm.$emit('update:modelValue', 25);

      expect(table.emitted('update:pageSize')).toEqual([[25]]);
      expect(table.emitted('update:page')).toEqual([[1]]);
      expect(table.emitted('page')).toEqual([[{ page: 1, pageSize: 25 }]]);
    });

    it('reports the range of rows shown out of the total', async () => {
      const { wrapper } = await mountDataTable({ page: 5, pageSize: 10, total: 130 });

      expect(wrapper.find('p[aria-live="polite"]').text()).toBe('41–50 of 130');
    });
  });

  describe('client-side paging', () => {
    it('shows only the current page of rows, and counts every row', async () => {
      const { wrapper } = await mountDataTable({ lazy: false, page: 5, pageSize: 10, rows: manyRows });

      expect(wrapper.findAll('tbody tr').map((tr) => tr.find('td').text())).toEqual([
        'Name 41',
        'Name 42',
        'Name 43',
        'Name 44',
        'Name 45'
      ]);
      expect(wrapper.find('p[aria-live="polite"]').text()).toBe('41–45 of 45');
    });

    it('moves back to the last page when rows are removed from the end', async () => {
      const { table, props } = await mountDataTable({ lazy: false, page: 5, pageSize: 10, rows: manyRows });

      props.rows = manyRows.slice(0, 35);
      await nextTick();

      expect(table.emitted('update:page')).toEqual([[4]]);
    });

    it('shows every row without paginator', async () => {
      const { wrapper } = await mountDataTable({ lazy: false, paginator: false, rows: manyRows });

      expect(wrapper.findAll('tbody tr')).toHaveLength(45);
    });
  });

  describe('accessibility', () => {
    it('has no axe violations', async () => {
      const { wrapper } = await mountDataTable();

      await expectNoAxeViolations(wrapper.element);
    });
  });
});
