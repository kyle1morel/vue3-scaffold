import type { components, operations, paths } from './generated';

/**
 * JSON request body of an API operation, by its operationId in the types generated from the backend OpenAPI spec.
 * A union of ids gives the union of their bodies.
 * @example RequestBody<'searchUsers'>
 */
export type RequestBody<Id extends keyof operations> = Id extends unknown
  ? operations[Id] extends { requestBody?: { content: { 'application/json': infer B } } }
    ? B
    : never
  : never;

/**
 * Query string parameters of an API operation, by its operationId in the generated OpenAPI types.
 * A union of ids gives the union of their parameters.
 * @example QueryParams<'searchUsers'>
 */
export type QueryParams<Id extends keyof operations> = Id extends unknown
  ? operations[Id] extends { parameters: { query?: infer Q } }
    ? NonNullable<Q>
    : never
  : never;

/**
 * Named schema from the generated OpenAPI types, such as a response resource.
 * @example Schema<'User'>
 */
export type Schema<Name extends keyof components['schemas']> = components['schemas'][Name];

// Distributes over a union, so a response without a JSON body, or the undefined of an optional request body, adds
// nothing; nothing at all gives never.
type JsonBody<R> = R extends { content: { 'application/json': infer B } } ? B : never;

/**
 * JSON body of an operation's success (200 or 201) response; a declared 204 adds undefined, so an operation that only
 * returns 204 gives undefined.
 * @example SuccessBody<ApiOperation<'get', '/user/me'>>
 */
export type SuccessBody<O> = O extends { responses: infer R }
  ? JsonBody<R[keyof R & (200 | 201)]> | (204 extends keyof R ? undefined : never)
  : never;

/**
 * JSON body of an API operation's success response, by its operationId in the generated OpenAPI types.
 * A union of ids gives the union of their bodies.
 * @example ResponseBody<'searchUsers'>
 */
export type ResponseBody<Id extends keyof operations> = Id extends unknown ? SuccessBody<operations[Id]> : never;

/** HTTP methods the API client sends. */
export type HttpMethod = 'get' | 'post' | 'put' | 'patch' | 'delete';

/**
 * API paths that declare the method, written as the OpenAPI spec writes them.
 * @example ApiPath<'get'> // '/submission' | '/submission/{submissionId}' | '/user/me'
 */
export type ApiPath<M extends HttpMethod> = {
  [P in keyof paths]: [NonNullable<paths[P][M]>] extends [never] ? never : P;
}[keyof paths];

/**
 * The operation a method and path name in the generated OpenAPI types.
 * @example ApiOperation<'get', '/submission/{submissionId}'>
 */
export type ApiOperation<M extends HttpMethod, P extends ApiPath<M>> = NonNullable<paths[P][M]>;

type PathArgs<O> = O extends { parameters: { path: infer A } } ? { path: A } : { path?: never };

type QueryArgs<O> = O extends { parameters: { query: infer Q } }
  ? { query: Q }
  : O extends { parameters: { query?: infer Q } }
    ? { query?: Q }
    : { query?: never };

type BodyArgs<O> = O extends { requestBody: infer R }
  ? { body: JsonBody<R> }
  : O extends { requestBody?: infer R }
    ? [JsonBody<R>] extends [never]
      ? { body?: never }
      : { body?: JsonBody<R> }
    : { body?: never };

/**
 * What a request to an operation takes: its path parameters, its query and its JSON body, each required when the spec
 * requires it and forbidden when the operation has none, and a signal to abort it.
 * @example RequestArgs<ApiOperation<'get', '/submission/{submissionId}'>> // { path: { submissionId: string }, ... }
 */
export type RequestArgs<O> = PathArgs<O> & QueryArgs<O> & BodyArgs<O> & { signal?: AbortSignal };
