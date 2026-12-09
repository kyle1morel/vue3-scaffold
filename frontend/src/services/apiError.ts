import type { Problem } from '@/types';

/**
 * A failed API request, so callers can branch on the status without depending on the HTTP client.
 */
export class ApiError extends Error {
  override name = 'ApiError';

  /** The response status, or undefined when no response arrived, as on a timeout or a network failure. */
  readonly status: number | undefined;

  /** The problem details the API sent, if any. */
  readonly problem: Problem | undefined;

  /**
   * @param message - The error message.
   * @param options - The cause, and the response status and problem details if a response arrived.
   */
  constructor(message: string, options: ErrorOptions & { status?: number; problem?: Problem } = {}) {
    super(message, { cause: options.cause });
    this.status = options.status;
    this.problem = options.problem;
  }
}

/**
 * @param error - Any thrown value.
 * @returns Whether the value is a failed API request.
 */
export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}
