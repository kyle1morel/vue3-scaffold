import { flushPromises } from '@vue/test-utils';

import { confirmRequest } from '@/composables/useConfirm';
import { deleteSubmission, listSubmissions } from '@/services/submission';
import { RouteName } from '@/utils/enums';
import { showError } from '@/utils/utils';
import SubmissionsView from '@/views/SubmissionsView.vue';

import { expectNoAxeViolations } from '../../expectNoAxeViolations';
import { mountComponent } from '../../mountComponent';

import type { Submission } from '@/types';

// Mocks

const mockToast = { error: vi.fn(), info: vi.fn(), success: vi.fn(), warn: vi.fn() };

vi.mock('@/composables/useToast', () => ({
  useToast: () => mockToast
}));

vi.mock('@/services/submission', () => ({
  deleteSubmission: vi.fn(),
  listSubmissions: vi.fn()
}));

// Fixtures

const testSubmission = {
  id: '0b6a1f3e-6d2c-4f0e-9a51-3c8e2d7b4a10',
  firstName: 'Jane',
  email: 'jane.doe@example.com',
  province: 'BC',
  city: 'Victoria',
  quantity: 3,
  createdAt: '2026-01-15T18:30:00.000Z'
} as Submission;

// Clicks the row's delete button and accepts the confirm dialog it opens, as layout/ConfirmDialog does
async function deleteAndAccept(wrapper: Awaited<ReturnType<typeof mountSubmissionsView>>['wrapper']) {
  await wrapper.find('button[aria-label="Delete the submission from Jane"]').trigger('click');
  confirmRequest.value!.resolve(true);
  confirmRequest.value = undefined;
  await flushPromises();
}

// Mount

async function mountSubmissionsView() {
  const { wrapper } = mountComponent(SubmissionsView, { errorHandler: showError });
  await flushPromises();

  return { wrapper };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(deleteSubmission).mockResolvedValue(undefined);
  confirmRequest.value = undefined;
});

// Tests

describe('SubmissionsView', () => {
  describe('loading', () => {
    it('loads the first page of 10 on mount', async () => {
      vi.mocked(listSubmissions).mockResolvedValue({ items: [testSubmission], total: 1 });

      await mountSubmissionsView();

      expect(listSubmissions).toHaveBeenCalledWith({ page: 1, pageSize: 10 }, expect.any(AbortSignal));
    });

    it('loads the 1-based page the table asks for, at its page size', async () => {
      vi.mocked(listSubmissions).mockResolvedValue({ items: [testSubmission], total: 60 });
      const { wrapper } = await mountSubmissionsView();

      const table = wrapper.findComponent({ name: 'DataTable' });
      table.vm.$emit('update:pageSize', 25);
      table.vm.$emit('update:page', 3);
      table.vm.$emit('page', { page: 3, pageSize: 25 });
      await flushPromises();

      expect(listSubmissions).toHaveBeenLastCalledWith({ page: 3, pageSize: 25 }, expect.any(AbortSignal));
    });

    it('loads the first page sorted by the column header pressed, then unsorted on the third press', async () => {
      vi.mocked(listSubmissions).mockResolvedValue({ items: [testSubmission], total: 60 });
      const { wrapper } = await mountSubmissionsView();
      const submittedButton = () => wrapper.find('th button');

      await submittedButton().trigger('click');
      await flushPromises();
      expect(listSubmissions).toHaveBeenLastCalledWith(
        {
          page: 1,
          pageSize: 10,
          sortField: 'createdAt',
          sortOrder: 'asc'
        },
        expect.any(AbortSignal)
      );

      await submittedButton().trigger('click');
      await flushPromises();
      expect(listSubmissions).toHaveBeenLastCalledWith(
        {
          page: 1,
          pageSize: 10,
          sortField: 'createdAt',
          sortOrder: 'desc'
        },
        expect.any(AbortSignal)
      );

      await submittedButton().trigger('click');
      await flushPromises();
      expect(vi.mocked(listSubmissions).mock.lastCall).toStrictEqual([
        { page: 1, pageSize: 10 },
        expect.any(AbortSignal)
      ]);
    });

    it('loads the first page of matches once typing in the search pauses', async () => {
      vi.mocked(listSubmissions).mockResolvedValue({ items: [testSubmission], total: 60 });
      const { wrapper } = await mountSubmissionsView();
      wrapper.findComponent({ name: 'DataTable' }).vm.$emit('update:page', 3);
      vi.useFakeTimers();

      const search = wrapper.find('input[type="search"]');
      await search.setValue(' vic');
      await search.setValue(' vict ');
      vi.advanceTimersByTime(300);
      vi.useRealTimers();
      await flushPromises();

      expect(listSubmissions).toHaveBeenCalledTimes(2);
      expect(listSubmissions).toHaveBeenLastCalledWith(
        { page: 1, pageSize: 10, search: 'vict' },
        expect.any(AbortSignal)
      );
    });

    it('shows an error toast when loading fails', async () => {
      vi.mocked(listSubmissions).mockRejectedValue(new Error('load failed'));

      const { wrapper } = await mountSubmissionsView();

      expect(mockToast.error).toHaveBeenCalledWith('Unable to load submissions. Please try again.');
      expect(wrapper.findComponent({ name: 'DataTable' }).props('loading')).toBe(false);
    });
  });

  describe('rendering', () => {
    it('renders a row per submission', async () => {
      vi.mocked(listSubmissions).mockResolvedValue({ items: [testSubmission], total: 1 });

      const { wrapper } = await mountSubmissionsView();

      const row = wrapper.find('tbody tr');
      expect(row.text()).toContain('Jane');
      expect(row.text()).toContain('jane.doe@example.com');
      expect(row.text()).toContain('Victoria');
      expect(row.text()).toContain('2026 Jan 15');
    });

    it('passes the total to the paginator', async () => {
      vi.mocked(listSubmissions).mockResolvedValue({ items: [testSubmission], total: 42 });

      const { wrapper } = await mountSubmissionsView();

      expect(wrapper.findComponent({ name: 'DataTable' }).props('total')).toBe(42);
    });

    it('shows the empty message when there are no submissions', async () => {
      vi.mocked(listSubmissions).mockResolvedValue({ items: [], total: 0 });

      const { wrapper } = await mountSubmissionsView();

      expect(wrapper.text()).toContain('No submissions yet.');
    });

    it('says when nothing matches the search', async () => {
      vi.mocked(listSubmissions).mockResolvedValue({ items: [], total: 0 });
      const { wrapper } = await mountSubmissionsView();

      await wrapper.find('input[type="search"]').setValue('zzz');

      expect(wrapper.text()).toContain('No submissions match your search.');
      // Leaving the page drops the pending search, so it can't load into a later test
      wrapper.unmount();
    });

    it('links each row to its read only view', async () => {
      vi.mocked(listSubmissions).mockResolvedValue({ items: [testSubmission], total: 1 });

      const { wrapper } = await mountSubmissionsView();

      const link = wrapper.findComponent({ name: 'RouterLinkStub' });
      expect(link.props('to')).toEqual({ name: RouteName.SUBMISSION, params: { submissionId: testSubmission.id } });
      expect(link.attributes('aria-label')).toBe('View the submission from Jane');
    });
  });

  describe('delete', () => {
    it('asks for confirmation before deleting', async () => {
      vi.mocked(listSubmissions).mockResolvedValue({ items: [testSubmission], total: 1 });
      const { wrapper } = await mountSubmissionsView();

      await wrapper.find('button[aria-label="Delete the submission from Jane"]').trigger('click');

      expect(confirmRequest.value).toEqual(
        expect.objectContaining({
          message: 'Delete the submission from Jane? It will no longer appear in the list.',
          title: 'Delete submission?'
        })
      );
      expect(deleteSubmission).not.toHaveBeenCalled();
    });

    it('deletes the submission and reloads the page once confirmed', async () => {
      vi.mocked(listSubmissions).mockResolvedValue({ items: [testSubmission, testSubmission], total: 2 });
      const { wrapper } = await mountSubmissionsView();

      await deleteAndAccept(wrapper);

      expect(deleteSubmission).toHaveBeenCalledWith(testSubmission.id);
      expect(mockToast.success).toHaveBeenCalledWith('Submission deleted');
      expect(listSubmissions).toHaveBeenCalledTimes(2);
      expect(listSubmissions).toHaveBeenLastCalledWith({ page: 1, pageSize: 10 }, expect.any(AbortSignal));
    });

    it('shows the page before when the last row on a page is deleted', async () => {
      vi.mocked(listSubmissions).mockResolvedValue({ items: [testSubmission], total: 11 });
      const { wrapper } = await mountSubmissionsView();
      wrapper.findComponent({ name: 'DataTable' }).vm.$emit('update:page', 2);
      await flushPromises();

      await deleteAndAccept(wrapper);

      expect(listSubmissions).toHaveBeenLastCalledWith({ page: 1, pageSize: 10 }, expect.any(AbortSignal));
    });

    it('shows an error and keeps the rows when the delete fails', async () => {
      vi.mocked(listSubmissions).mockResolvedValue({ items: [testSubmission], total: 1 });
      vi.mocked(deleteSubmission).mockRejectedValue(new Error('delete failed'));
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
      const { wrapper } = await mountSubmissionsView();

      await deleteAndAccept(wrapper);

      expect(mockToast.error).toHaveBeenCalledWith('Unable to delete the submission. Please try again.');
      expect(listSubmissions).toHaveBeenCalledOnce();
      consoleError.mockRestore();
    });
  });

  describe('accessibility', () => {
    it('has no axe violations with submissions', async () => {
      vi.mocked(listSubmissions).mockResolvedValue({ items: [testSubmission], total: 1 });
      const { wrapper } = await mountSubmissionsView();

      await expectNoAxeViolations(wrapper.element);
    });

    it('has no axe violations when empty', async () => {
      vi.mocked(listSubmissions).mockResolvedValue({ items: [], total: 0 });
      const { wrapper } = await mountSubmissionsView();

      await expectNoAxeViolations(wrapper.element);
    });
  });
});
