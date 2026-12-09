import axios, { AxiosError } from 'axios';

import { StorageKey } from '@/utils/enums';

import { ApiError } from './apiError';
import AuthService from './auth';
import { getCachedConfig } from './config';

import type { AxiosRequestConfig, InternalAxiosRequestConfig } from 'axios';
import type { User } from 'oidc-client-ts';
import type { Problem } from '@/types';

// Set on the retry after a 401, so a request that fails again isn't retried forever. Kept out of AxiosRequestConfig so
// callers can't set it to skip renewal; axios carries unknown config keys through to the retry's error.
type RetryConfig = AxiosRequestConfig & { authRetried?: boolean };

const instance = axios.create({ timeout: 10000 });

// Shared so that requests failing together on the same expired token wait on one renewal.
let renewal: Promise<User | null> | undefined;

instance.interceptors.request.use(async (cfg: InternalAxiosRequestConfig) => {
  // Read per request, as the config is only cached once the app has bootstrapped.
  const appConfig = getCachedConfig();
  if (!appConfig) throw new Error('Unable to obtain config');
  cfg.baseURL = `${window.location.origin}/${appConfig.apiPath}`;

  const user = await new AuthService().getUser();
  if (!!user && !user.expired) {
    cfg.headers.Authorization = `Bearer ${user.access_token}`;
  }
  return cfg;
});

instance.interceptors.response.use(undefined, async (error: unknown) => {
  if (!(error instanceof AxiosError)) throw error;

  const { response } = error;
  const config = error.config as RetryConfig | undefined;
  // Without a stored user there's no session to renew, as for an anonymous request.
  if (response?.status === 401 && config && !config.authRetried && (await new AuthService().getUser())) {
    const retry: RetryConfig = { ...config, authRetried: true };
    if (await renewSession()) return instance.request(retry);
    await endSession();
  }

  throw new ApiError(error.message, {
    cause: error,
    status: response?.status,
    problem: isProblem(response?.data) ? response.data : undefined
  });
});

/**
 * Renews the session, once for all the requests waiting on it.
 * @returns The renewed user, or null if the session couldn't be renewed.
 */
function renewSession(): Promise<User | null> {
  renewal ??= new AuthService()
    .renew()
    // Any failure means the session is over, which the caller handles by sending the user to log in.
    .catch(() => null)
    .finally(() => {
      renewal = undefined;
    });
  return renewal;
}

/**
 * Forgets the user and sends them to log in, returning them to this page afterwards, as the router guard does.
 */
async function endSession() {
  await new AuthService().removeUser();

  const { pathname, search, hash } = window.location;
  globalThis.sessionStorage.setItem(StorageKey.AUTH, `${pathname}${search}${hash}`);
  // main.ts owns the router instance, so this can't push a route; the login page needs no app state anyway.
  window.location.assign('/oidc/login');
}

/**
 * @param data - A response body.
 * @returns Whether the body is RFC 9457 problem details.
 */
function isProblem(data: unknown): data is Problem {
  return typeof data === 'object' && data !== null && 'title' in data && 'status' in data;
}

/**
 * @returns The shared axios instance for API requests, which adds the API base URL and the user's access token, and
 * rejects with an ApiError. A 401 renews the session once and retries; if the session can't be renewed, the user is
 * sent to log in again.
 */
export function appAxios() {
  return instance;
}
