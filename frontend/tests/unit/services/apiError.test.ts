import { AxiosError } from 'axios';

import { ApiError, isApiError } from '@/services/apiError';

// Mocks

// Fixtures

const testProblem = { type: 'about:blank', title: 'Not Found', status: 404 };

// Mount

// Tests

describe('apiError', () => {
  describe('ApiError', () => {
    it('keeps the status, problem details and cause', () => {
      const cause = new AxiosError('Request failed');

      const error = new ApiError('Request failed', { cause, status: 404, problem: testProblem });

      expect(error).toMatchObject({ name: 'ApiError', message: 'Request failed', status: 404, problem: testProblem });
      expect(error.cause).toBe(cause);
    });

    it('has no status or problem when no response arrived', () => {
      const error = new ApiError('timeout');

      expect(error.status).toBeUndefined();
      expect(error.problem).toBeUndefined();
    });
  });

  describe('isApiError', () => {
    it('is true for an ApiError', () => {
      expect(isApiError(new ApiError('Request failed', { status: 500 }))).toBe(true);
    });

    it('is false for other errors and values', () => {
      expect(isApiError(new AxiosError('Request failed'))).toBe(false);
      expect(isApiError(new Error('boom'))).toBe(false);
      expect(isApiError({ name: 'ApiError', status: 404 })).toBe(false);
      expect(isApiError(undefined)).toBe(false);
    });
  });
});
