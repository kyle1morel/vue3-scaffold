import { appAxios } from '@/services/interceptors';
import { getCurrentUser, searchUsers } from '@/services/user';

// Mocks

vi.mock('@/services/interceptors', () => ({
  appAxios: vi.fn()
}));

// Fixtures

const mockRequest = vi.fn();

// Mount

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(appAxios).mockReturnValue({ request: mockRequest } as never);
});

// Tests

describe('user service', () => {
  describe('getCurrentUser', () => {
    it('gets and returns the current user', async () => {
      const user = { id: 'user-1', firstName: 'John' };
      mockRequest.mockResolvedValue({ status: 200, data: user });

      const result = await getCurrentUser();

      expect(mockRequest).toHaveBeenCalledTimes(1);
      expect(mockRequest).toHaveBeenCalledWith({
        method: 'get',
        url: '/user/me',
        params: undefined,
        data: undefined,
        signal: undefined
      });
      expect(result).toEqual(user);
    });

    it('propagates errors', async () => {
      const error = new Error('request failed');
      mockRequest.mockRejectedValue(error);

      await expect(getCurrentUser()).rejects.toThrow(error);
    });
  });

  describe('searchUsers', () => {
    it('posts search criteria and returns users', async () => {
      const filters = { id: ['user-1'] };
      const users = [
        { id: 'user-1', firstName: 'John' },
        { id: 'user-2', firstName: 'Jane' }
      ];
      mockRequest.mockResolvedValue({ status: 200, data: users });

      const result = await searchUsers(filters as never);

      expect(mockRequest).toHaveBeenCalledTimes(1);
      expect(mockRequest).toHaveBeenCalledWith({
        method: 'post',
        url: '/user/search',
        params: undefined,
        data: filters,
        signal: undefined
      });
      expect(result).toEqual(users);
    });

    it('propagates errors', async () => {
      const error = new Error('search failed');
      mockRequest.mockRejectedValue(error);

      await expect(searchUsers({} as never)).rejects.toThrow(error);
    });
  });
});
