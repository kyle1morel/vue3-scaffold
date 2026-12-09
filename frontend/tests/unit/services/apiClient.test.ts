import { api, apiRaw } from '@/services/apiClient';
import { appAxios } from '@/services/interceptors';

// Mocks

vi.mock('@/services/interceptors', () => ({
  appAxios: vi.fn()
}));

// Fixtures

const mockRequest = vi.fn();

const testBody = { firstName: 'Jane', email: 'jane.doe@example.com', province: 'BC', contactMethod: 'email' } as const;

// Mount

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(appAxios).mockReturnValue({ request: mockRequest } as never);
});

// Tests

describe('apiClient', () => {
  describe('api', () => {
    it('sends to the path and resolves to the response data', async () => {
      mockRequest.mockResolvedValue({ status: 200, data: { sub: 'user-1' } });

      const res = await api.get('/user/me');

      expect(mockRequest).toHaveBeenCalledTimes(1);
      expect(mockRequest).toHaveBeenCalledWith({
        method: 'get',
        url: '/user/me',
        params: undefined,
        data: undefined,
        signal: undefined
      });
      expect(res).toEqual({ sub: 'user-1' });
    });

    it('fills in and encodes path parameters', async () => {
      mockRequest.mockResolvedValue({ status: 200, data: {} });

      await api.get('/submission/{submissionId}', { path: { submissionId: 'a/b c' } });

      expect(mockRequest).toHaveBeenCalledTimes(1);
      expect(mockRequest).toHaveBeenCalledWith(expect.objectContaining({ url: '/submission/a%2Fb%20c' }));
    });

    it('sends the query as params with the abort signal', async () => {
      mockRequest.mockResolvedValue({ status: 200, data: { items: [], total: 0 } });
      const { signal } = new AbortController();

      await api.get('/submission', { query: { page: 2, pageSize: 25 }, signal });

      expect(mockRequest).toHaveBeenCalledTimes(1);
      expect(mockRequest).toHaveBeenCalledWith({
        method: 'get',
        url: '/submission',
        params: { page: 2, pageSize: 25 },
        data: undefined,
        signal
      });
    });

    it('sends the body as data', async () => {
      mockRequest.mockResolvedValue({ status: 201, data: { id: 'submission-1' } });

      const res = await api.post('/submission', { body: testBody });

      expect(mockRequest).toHaveBeenCalledTimes(1);
      expect(mockRequest).toHaveBeenCalledWith(
        expect.objectContaining({ method: 'post', url: '/submission', data: testBody })
      );
      expect(res).toEqual({ id: 'submission-1' });
    });

    it('resolves to undefined for a 204 instead of the empty string axios reports', async () => {
      mockRequest.mockResolvedValue({ status: 204, data: '' });

      const res = await api.delete('/submission/{submissionId}', { path: { submissionId: 'submission-1' } });

      expect(mockRequest).toHaveBeenCalledTimes(1);
      expect(mockRequest).toHaveBeenCalledWith(
        expect.objectContaining({ method: 'delete', url: '/submission/submission-1' })
      );
      expect(res).toBeUndefined();
    });

    it('throws rather than send a request missing a path parameter', async () => {
      // @ts-expect-error the path parameter is required
      await expect(api.get('/submission/{submissionId}')).rejects.toThrow(
        'Missing path parameter "submissionId" for /submission/{submissionId}'
      );
      expect(mockRequest).not.toHaveBeenCalled();
    });

    it('propagates errors', async () => {
      const error = new Error('boom');
      mockRequest.mockRejectedValue(error);

      await expect(api.get('/user/me')).rejects.toBe(error);
    });
  });

  describe('apiRaw', () => {
    it('resolves to the full axios response', async () => {
      const response = { status: 200, data: { sub: 'user-1' }, headers: { 'x-total-count': '1' } };
      mockRequest.mockResolvedValue(response);

      const res = await apiRaw.get('/user/me');

      expect(mockRequest).toHaveBeenCalledTimes(1);
      expect(mockRequest).toHaveBeenCalledWith(expect.objectContaining({ method: 'get', url: '/user/me' }));
      expect(res).toBe(response);
    });

    it('keeps the empty data of a 204', async () => {
      const response = { status: 204, data: '' };
      mockRequest.mockResolvedValue(response);

      const res = await apiRaw.delete('/submission/{submissionId}', { path: { submissionId: 'submission-1' } });

      expect(res).toBe(response);
    });
  });

  // Type-level assertions, enforced by the typecheck that runs before tests
  describe('types', () => {
    it('types the result from the operation at the path', () => {
      expectTypeOf(api.get('/user/me')).resolves.toHaveProperty('sub').toEqualTypeOf<string>();
      expectTypeOf(api.get('/submission')).resolves.toHaveProperty('total').toEqualTypeOf<number>();
      expectTypeOf(
        api.delete('/submission/{submissionId}', { path: { submissionId: 'x' } })
      ).resolves.toEqualTypeOf<undefined>();
    });

    it('rejects a path, method or arguments the spec does not declare', () => {
      // Never called: only the typecheck reads these.
      const unsent = () => [
        // @ts-expect-error not a path in the spec
        api.get('/submissions'),
        // @ts-expect-error the path has no PUT
        api.put('/submission/{submissionId}', { path: { submissionId: 'x' } }),
        // @ts-expect-error not the operation's body
        api.post('/submission', { body: { nope: 1 } }),
        // @ts-expect-error the operation takes no body
        api.get('/user/me', { body: {} })
      ];

      expectTypeOf(unsent).toBeFunction();
    });
  });
});
