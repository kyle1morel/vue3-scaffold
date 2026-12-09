import { AxiosError } from 'axios';

import { ApiError } from '@/services/apiError';
import { getCachedConfig } from '@/services/config';
import { appAxios } from '@/services/interceptors';
import { StorageKey } from '@/utils/enums';

import type { AxiosAdapter, AxiosResponse, InternalAxiosRequestConfig } from 'axios';
import type { Config } from '@/types';

// Mocks

const getUserMock = vi.fn();
const renewMock = vi.fn();
const removeUserMock = vi.fn();

vi.mock('@/services/auth', () => ({
  default: class {
    getUser = getUserMock;
    renew = renewMock;
    removeUser = removeUserMock;
  }
}));

vi.mock('@/services/config', () => ({
  getCachedConfig: vi.fn()
}));

// Fixtures

const baseConfig = {
  features: {},
  gitRev: 'abc123',
  idpList: [],
  apiPath: 'api/v1',
  oidc: {}
} as Config;

const expiredUser = { access_token: 'old-token', expired: true };
const freshUser = { access_token: 'new-token', expired: false };

const testProblem = { type: 'about:blank', title: 'Not Found', status: 404 };

/**
 * @param status - The response status.
 * @param data - The response body.
 * @returns An adapter that responds with the status, rejecting as axios does for an error status.
 */
function respond(status: number, data: unknown = {}): AxiosAdapter {
  return (config: InternalAxiosRequestConfig) => {
    const response = { data, status, statusText: '', headers: {}, config } as AxiosResponse;
    if (status < 400) return Promise.resolve(response);
    return Promise.reject(new AxiosError('Request failed', AxiosError.ERR_BAD_REQUEST, config, null, response));
  };
}

/**
 * @param adapter - The mocked adapter.
 * @param call - The index of the call.
 * @returns The request config the adapter received on that call.
 */
function sentConfig(adapter: ReturnType<typeof vi.fn<AxiosAdapter>>, call = 0) {
  return adapter.mock.calls[call]![0];
}

// Mount

let assignMock: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.clearAllMocks();
  vi.mocked(getCachedConfig).mockReturnValue(baseConfig);
  globalThis.sessionStorage.clear();
  assignMock = vi.spyOn(window.location, 'assign').mockImplementation(() => {});
});

afterEach(() => {
  assignMock.mockRestore();
});

// Tests

describe('appAxios', () => {
  describe('requests', () => {
    it('returns the same instance every time', () => {
      expect(appAxios()).toBe(appAxios());
    });

    it('rejects when no cached config is available', async () => {
      vi.mocked(getCachedConfig).mockReturnValue(null);
      const adapter = vi.fn<AxiosAdapter>(respond(200));

      await expect(appAxios().get('/test', { adapter })).rejects.toThrow('Unable to obtain config');
      expect(adapter).not.toHaveBeenCalled();
    });

    it('sends to the app api path with a 10s timeout', async () => {
      const adapter = vi.fn<AxiosAdapter>(respond(200));

      await appAxios().get('/test', { adapter });

      expect(sentConfig(adapter).baseURL).toBe(`${window.location.origin}/api/v1`);
      expect(sentConfig(adapter).timeout).toBe(10000);
    });

    it('attaches a bearer token when a non-expired user is present', async () => {
      getUserMock.mockResolvedValue(freshUser);
      const adapter = vi.fn<AxiosAdapter>(respond(200));

      await appAxios().get('/test', { adapter });

      expect(sentConfig(adapter).headers.Authorization).toBe('Bearer new-token');
    });

    it('does not attach a token when the user is expired', async () => {
      getUserMock.mockResolvedValue(expiredUser);
      const adapter = vi.fn<AxiosAdapter>(respond(200));

      await appAxios().get('/test', { adapter });

      expect(sentConfig(adapter).headers.Authorization).toBeUndefined();
    });

    it('does not attach a token when there is no user', async () => {
      getUserMock.mockResolvedValue(null);
      const adapter = vi.fn<AxiosAdapter>(respond(200));

      await appAxios().get('/test', { adapter });

      expect(sentConfig(adapter).headers.Authorization).toBeUndefined();
    });
  });

  describe('errors', () => {
    it('rejects with an ApiError carrying the status and problem details', async () => {
      const adapter = vi.fn<AxiosAdapter>(respond(404, testProblem));

      const error = await appAxios()
        .get('/test', { adapter })
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(ApiError);
      expect(error).toMatchObject({ status: 404, problem: testProblem });
      expect((error as ApiError).cause).toBeInstanceOf(AxiosError);
    });

    it('leaves out a body that is not problem details', async () => {
      const adapter = vi.fn<AxiosAdapter>(respond(500, '<html>Bad Gateway</html>'));

      await expect(appAxios().get('/test', { adapter })).rejects.toMatchObject({ status: 500, problem: undefined });
    });

    it('has no status when no response arrived', async () => {
      const adapter = vi.fn<AxiosAdapter>((config) =>
        Promise.reject(new AxiosError('timeout', AxiosError.ECONNABORTED, config))
      );

      const error = await appAxios()
        .get('/test', { adapter })
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(ApiError);
      expect((error as ApiError).status).toBeUndefined();
    });
  });

  describe('session renewal', () => {
    let user: typeof expiredUser | typeof freshUser | null;

    beforeEach(() => {
      user = expiredUser;
      getUserMock.mockImplementation(async () => user);
      renewMock.mockImplementation(async () => (user = freshUser));
    });

    it('renews the session on a 401 and retries with the new token', async () => {
      const adapter = vi.fn<AxiosAdapter>().mockImplementationOnce(respond(401)).mockImplementation(respond(200, 'ok'));

      const res = await appAxios().get('/test', { adapter });

      expect(res.data).toBe('ok');
      expect(renewMock).toHaveBeenCalledTimes(1);
      expect(renewMock).toHaveBeenCalledWith();
      expect(adapter).toHaveBeenCalledTimes(2);
      expect(sentConfig(adapter, 1).headers.Authorization).toBe('Bearer new-token');
      expect(assignMock).not.toHaveBeenCalled();
    });

    it('renews once for requests that fail together', async () => {
      const adapter = vi
        .fn<AxiosAdapter>()
        .mockImplementationOnce(respond(401))
        .mockImplementationOnce(respond(401))
        .mockImplementation(respond(200));

      await Promise.all([appAxios().get('/a', { adapter }), appAxios().get('/b', { adapter })]);

      expect(renewMock).toHaveBeenCalledTimes(1);
      expect(renewMock).toHaveBeenCalledWith();
      expect(adapter).toHaveBeenCalledTimes(4);
    });

    it('rejects without retrying again when the retry also gets a 401', async () => {
      const adapter = vi.fn<AxiosAdapter>(respond(401));

      await expect(appAxios().get('/test', { adapter })).rejects.toMatchObject({ name: 'ApiError', status: 401 });
      expect(renewMock).toHaveBeenCalledTimes(1);
      expect(renewMock).toHaveBeenCalledWith();
      expect(adapter).toHaveBeenCalledTimes(2);
      expect(assignMock).not.toHaveBeenCalled();
    });

    it('sends the user to log in, returning them here, when the session cannot be renewed', async () => {
      window.history.replaceState({}, '', '/submissions?page=2#top');
      renewMock.mockRejectedValue(new Error('login_required'));
      const adapter = vi.fn<AxiosAdapter>(respond(401));

      await expect(appAxios().get('/test', { adapter })).rejects.toMatchObject({ name: 'ApiError', status: 401 });
      expect(adapter).toHaveBeenCalledTimes(1);
      expect(removeUserMock).toHaveBeenCalledTimes(1);
      expect(removeUserMock).toHaveBeenCalledWith();
      expect(globalThis.sessionStorage.getItem(StorageKey.AUTH)).toBe('/submissions?page=2#top');
      expect(assignMock).toHaveBeenCalledTimes(1);
      expect(assignMock).toHaveBeenCalledWith('/oidc/login');
    });

    it('does not renew when there is no stored user', async () => {
      user = null;
      const adapter = vi.fn<AxiosAdapter>(respond(401));

      await expect(appAxios().get('/test', { adapter })).rejects.toMatchObject({ name: 'ApiError', status: 401 });
      expect(renewMock).not.toHaveBeenCalled();
      expect(assignMock).not.toHaveBeenCalled();
    });
  });
});
