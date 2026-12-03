import { onScopeDispose, ref, shallowRef } from 'vue';

import type { Ref } from 'vue';

export interface PageRequest {
  page: number;
  pageSize: number;
}

/**
 * Holds one page of a server-paged list for a paginated DataTable, and loads it. A new load aborts the one before it,
 * and only the latest load's result or failure is kept.
 * @param fetchPage - Fetches a 1-based page, resolving to its items and the total across every page. Its signal aborts
 * when a newer load starts or the owning component unmounts.
 * @param options - The starting page size, 10 unless given.
 * @returns The page state to bind to the DataTable, `load` for its page event, and `reloadAfterRemove`.
 */
export function usePagedList<T>(
  fetchPage: (request: PageRequest, signal: AbortSignal) => Promise<{ items: T[]; total: number }>,
  { pageSize = 10 } = {}
) {
  const loading = ref(false);
  const page = ref(1);
  const size = ref(pageSize);
  const rows = shallowRef<T[]>([]) as Ref<T[]>;
  const total = ref(0);
  let controller: AbortController | undefined;

  async function load() {
    controller?.abort();
    const current = (controller = new AbortController());
    loading.value = true;
    try {
      const result = await fetchPage({ page: page.value, pageSize: size.value }, current.signal);
      // fetchPage may ignore the signal, and a superseded load's rows would undo a later sort, search or page change
      if (current.signal.aborted) return;
      rows.value = result.items;
      total.value = result.total;
    } catch (error) {
      // An aborted request rejects too, but nobody is waiting on it any more
      if (!current.signal.aborted) throw error;
    } finally {
      if (!current.signal.aborted) loading.value = false;
    }
  }

  // Leaving the page cancels its request; fail silently, as tests call this outside a component
  onScopeDispose(() => controller?.abort(), true);

  // Removing the last row on a page leaves it empty, so this shows the page before it.
  function reloadAfterRemove() {
    if (rows.value.length === 1 && page.value > 1) page.value--;
    return load();
  }

  return { load, loading, page, pageSize: size, reloadAfterRemove, rows, total };
}
