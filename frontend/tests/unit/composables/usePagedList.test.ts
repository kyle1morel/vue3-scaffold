import { effectScope } from 'vue';

import { usePagedList } from '@/composables/usePagedList';

import type { PageRequest } from '@/composables/usePagedList';

// Mocks

// Fixtures

// Rows numbered across every page, so each page's rows show where it starts
function testPages(total = 25) {
  return ({ page, pageSize }: PageRequest) => {
    const start = (page - 1) * pageSize;
    const items = Array.from({ length: Math.max(0, Math.min(pageSize, total - start)) }, (_, i) => start + i + 1);
    return Promise.resolve({ items, total });
  };
}

// Mount

function setup(fetchPage = vi.fn(testPages()), options?: { pageSize?: number }) {
  return { fetchPage, list: usePagedList(fetchPage, options) };
}

// Tests

describe('usePagedList', () => {
  describe('load', () => {
    it('loads the first page of 10 by default', async () => {
      const { fetchPage, list } = setup();

      await list.load();

      expect(fetchPage).toHaveBeenCalledWith({ page: 1, pageSize: 10 }, expect.any(AbortSignal));
      expect(list.rows.value).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
      expect(list.total.value).toBe(25);
    });

    it('starts at the page size it is given', async () => {
      const { fetchPage, list } = setup(undefined, { pageSize: 25 });

      await list.load();

      expect(fetchPage).toHaveBeenCalledWith({ page: 1, pageSize: 25 }, expect.any(AbortSignal));
    });

    it('loads the page and page size the table has moved to', async () => {
      const { fetchPage, list } = setup();
      list.page.value = 3;
      list.pageSize.value = 5;

      await list.load();

      expect(fetchPage).toHaveBeenCalledWith({ page: 3, pageSize: 5 }, expect.any(AbortSignal));
      expect(list.rows.value).toEqual([11, 12, 13, 14, 15]);
    });

    it('is loading only while the page is fetched', async () => {
      const { list } = setup();

      const loaded = list.load();
      expect(list.loading.value).toBe(true);
      await loaded;

      expect(list.loading.value).toBe(false);
    });

    it('stops loading and keeps the rows when the fetch fails', async () => {
      const fetchPage = vi.fn(testPages());
      const { list } = setup(fetchPage);
      await list.load();
      fetchPage.mockRejectedValueOnce(new Error('load failed'));

      await expect(list.load()).rejects.toThrow('load failed');

      expect(list.loading.value).toBe(false);
      expect(list.rows.value).toHaveLength(10);
    });

    it('keeps the latest load when an earlier one answers after it, ignoring its failure', async () => {
      let failFirst!: (error: Error) => void;
      const fetchPage = vi.fn(testPages());
      fetchPage.mockReturnValueOnce(new Promise((_, reject) => (failFirst = reject)));
      const { list } = setup(fetchPage);

      const first = list.load();
      list.page.value = 2;
      await list.load();
      failFirst(new Error('load failed'));
      await first;

      expect(list.rows.value).toEqual([11, 12, 13, 14, 15, 16, 17, 18, 19, 20]);
      expect(list.loading.value).toBe(false);
    });

    it('stays loading until the latest load answers', async () => {
      let answerSecond!: (page: { items: number[]; total: number }) => void;
      const fetchPage = vi.fn(testPages());
      fetchPage
        .mockImplementationOnce(testPages())
        .mockReturnValueOnce(new Promise((resolve) => (answerSecond = resolve)));
      const { list } = setup(fetchPage);

      const first = list.load();
      const second = list.load();
      await first;
      expect(list.loading.value).toBe(true);
      answerSecond({ items: [99], total: 1 });
      await second;

      expect(list.rows.value).toEqual([99]);
      expect(list.loading.value).toBe(false);
    });

    it('aborts the earlier request when a newer load starts', async () => {
      const signals: AbortSignal[] = [];
      const list = usePagedList((request, signal) => {
        signals.push(signal);
        return testPages()(request);
      });

      await Promise.all([list.load(), list.load()]);

      expect(signals.map((signal) => signal.aborted)).toEqual([true, false]);
    });

    it('aborts its request when its component unmounts', () => {
      let requestSignal!: AbortSignal;
      const scope = effectScope();
      const list = scope.run(() =>
        usePagedList((_, signal) => {
          requestSignal = signal;
          return new Promise<{ items: number[]; total: number }>(() => {});
        })
      )!;

      void list.load();
      scope.stop();

      expect(requestSignal.aborted).toBe(true);
    });
  });

  describe('reloadAfterRemove', () => {
    it('reloads the same page when other rows remain on it', async () => {
      const { fetchPage, list } = setup();
      list.page.value = 2;
      await list.load();

      await list.reloadAfterRemove();

      expect(fetchPage).toHaveBeenLastCalledWith({ page: 2, pageSize: 10 }, expect.any(AbortSignal));
    });

    it('shows the page before when the last row on a page is removed', async () => {
      const { fetchPage, list } = setup(vi.fn(testPages(21)));
      list.page.value = 3;
      await list.load();

      await list.reloadAfterRemove();

      expect(list.page.value).toBe(2);
      expect(fetchPage).toHaveBeenLastCalledWith({ page: 2, pageSize: 10 }, expect.any(AbortSignal));
    });

    it('stays on the first page when its last row is removed', async () => {
      const { fetchPage, list } = setup(vi.fn(testPages(1)));
      await list.load();

      await list.reloadAfterRemove();

      expect(list.page.value).toBe(1);
      expect(fetchPage).toHaveBeenLastCalledWith({ page: 1, pageSize: 10 }, expect.any(AbortSignal));
    });
  });
});
