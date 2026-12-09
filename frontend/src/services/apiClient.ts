import { appAxios } from './interceptors';

import type { AxiosResponse } from 'axios';
import type { ApiOperation, ApiPath, HttpMethod, RequestArgs, SuccessBody } from '@/types';

type Args<M extends HttpMethod, P extends ApiPath<M>> =
  Record<never, never> extends RequestArgs<ApiOperation<M, P>>
    ? [args?: RequestArgs<ApiOperation<M, P>>]
    : [args: RequestArgs<ApiOperation<M, P>>];

type Result<M extends HttpMethod, P extends ApiPath<M>> = SuccessBody<ApiOperation<M, P>>;

// What send reads at runtime; the public methods check the arguments against the operation instead.
interface SendArgs {
  path?: Record<string, string | number>;
  query?: object;
  body?: unknown;
  signal?: AbortSignal;
}

// A 204 has no body, which axios reports as an empty string.
const dataOf = <T>(res: AxiosResponse<T>) => (res.status === 204 ? undefined : res.data) as T;

/**
 * Sends a request to an API path, filling in its path parameters.
 * @param method - The HTTP method.
 * @param path - The path as the OpenAPI spec writes it, such as `/submission/{submissionId}`.
 * @param args - The path parameters, query, body and abort signal.
 * @returns The axios response.
 * @throws If the path names a parameter that args doesn't give.
 */
async function send<T>(method: HttpMethod, path: string, { path: params = {}, query, body, signal }: SendArgs = {}) {
  const url = path.replace(/\{(\w+)\}/g, (_, name: string) => {
    const value = params[name];
    // A cast can get past the types, and the request would otherwise go to a path ending in "undefined".
    if (value === undefined) throw new Error(`Missing path parameter "${name}" for ${path}`);
    return encodeURIComponent(String(value));
  });

  return appAxios().request<T>({ method, url, params: query, data: body, signal });
}

const raw =
  <M extends HttpMethod>(method: M) =>
  <P extends ApiPath<M>>(path: P, ...[args]: Args<M, P>) =>
    send<Result<M, P>>(method, path, args as SendArgs | undefined);

const unwrapped =
  <M extends HttpMethod>(method: M) =>
  async <P extends ApiPath<M>>(path: P, ...args: Args<M, P>) =>
    dataOf(await raw(method)(path, ...args));

/**
 * High-level API client that returns only response data.
 *
 * Each method takes a path as the OpenAPI spec writes it, and the operation at that path and method types the rest:
 * the path parameters, query and body it takes, and the response body it resolves to (undefined for a 204). A path or
 * method the spec doesn't declare doesn't compile.
 *
 * For cases where HTTP metadata (status, headers) is required, use `apiRaw` instead.
 * @example api.get('/submission/{submissionId}', { path: { submissionId } })
 */
export const api = {
  get: unwrapped('get'),
  post: unwrapped('post'),
  put: unwrapped('put'),
  patch: unwrapped('patch'),
  delete: unwrapped('delete')
};

/**
 * Low-level API client that resolves to the full axios response, typed like `api`.
 *
 * Use this only when HTTP metadata is required (e.g. pagination headers, file downloads, conditional logic based on
 * status codes). Prefer `api` for standard application requests.
 */
export const apiRaw = {
  get: raw('get'),
  post: raw('post'),
  put: raw('put'),
  patch: raw('patch'),
  delete: raw('delete')
};
