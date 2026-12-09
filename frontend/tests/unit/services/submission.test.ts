import { appAxios } from '@/services/interceptors';
import { createSubmission, deleteSubmission, getSubmission, listSubmissions } from '@/services/submission';

// Mocks

vi.mock('@/services/interceptors', () => ({
  appAxios: vi.fn()
}));

// Fixtures

const mockRequest = vi.fn();

const testBody = {
  firstName: 'Jane',
  email: 'jane.doe@example.com',
  province: 'BC',
  contactMethod: 'email'
} as const;

/**
 * @param config - The parts of the request config to expect.
 * @returns The full config the client sends, with the parts not given left undefined.
 */
function sent(config: { method: string; url: string; params?: object; data?: unknown; signal?: AbortSignal }) {
  return { params: undefined, data: undefined, signal: undefined, ...config };
}

// Mount

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(appAxios).mockReturnValue({ request: mockRequest } as never);
});

// Tests

describe('submission service', () => {
  describe('createSubmission', () => {
    it('posts the submission and returns the saved one', async () => {
      const saved = { id: 'submission-1', ...testBody };
      mockRequest.mockResolvedValue({ status: 201, data: saved });

      const result = await createSubmission(testBody);

      expect(mockRequest).toHaveBeenCalledTimes(1);
      expect(mockRequest).toHaveBeenCalledWith(sent({ method: 'post', url: '/submission', data: testBody }));
      expect(result).toEqual(saved);
    });

    it('propagates errors', async () => {
      const error = new Error('save failed');
      mockRequest.mockRejectedValue(error);

      await expect(createSubmission(testBody)).rejects.toThrow(error);
    });
  });

  describe('deleteSubmission', () => {
    it('deletes the submission by id', async () => {
      mockRequest.mockResolvedValue({ status: 204, data: '' });

      const result = await deleteSubmission('submission-1');

      expect(mockRequest).toHaveBeenCalledTimes(1);
      expect(mockRequest).toHaveBeenCalledWith(sent({ method: 'delete', url: '/submission/submission-1' }));
      expect(result).toBeUndefined();
    });

    it('propagates errors', async () => {
      const error = new Error('delete failed');
      mockRequest.mockRejectedValue(error);

      await expect(deleteSubmission('submission-1')).rejects.toThrow(error);
    });
  });

  describe('getSubmission', () => {
    it('gets the submission by id and returns it', async () => {
      const submission = { id: 'submission-1', firstName: 'Jane' };
      mockRequest.mockResolvedValue({ status: 200, data: submission });

      const result = await getSubmission('submission-1');

      expect(mockRequest).toHaveBeenCalledTimes(1);
      expect(mockRequest).toHaveBeenCalledWith(sent({ method: 'get', url: '/submission/submission-1' }));
      expect(result).toEqual(submission);
    });

    it('propagates errors', async () => {
      const error = new Error('load failed');
      mockRequest.mockRejectedValue(error);

      await expect(getSubmission('submission-1')).rejects.toThrow(error);
    });
  });

  describe('listSubmissions', () => {
    it('gets the page with the query and signal, and returns it', async () => {
      const page = { items: [{ id: 'submission-1' }], total: 1 };
      const { signal } = new AbortController();
      mockRequest.mockResolvedValue({ status: 200, data: page });

      const result = await listSubmissions({ page: 2, pageSize: 25 }, signal);

      expect(mockRequest).toHaveBeenCalledTimes(1);
      expect(mockRequest).toHaveBeenCalledWith(
        sent({ method: 'get', url: '/submission', params: { page: 2, pageSize: 25 }, signal })
      );
      expect(result).toEqual(page);
    });

    it('propagates errors', async () => {
      const error = new Error('load failed');
      mockRequest.mockRejectedValue(error);

      await expect(listSubmissions({ page: 1, pageSize: 10 })).rejects.toThrow(error);
    });
  });
});
