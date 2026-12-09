import { api } from './apiClient';

import type { QueryParams, RequestBody } from '@/types';

/**
 * Saves a demo form submission.
 * @param body - The submitted form values.
 * @returns A promise resolving to the saved submission.
 */
export function createSubmission(body: RequestBody<'createSubmission'>) {
  return api.post('/submission', { body });
}

/**
 * Soft deletes a submission.
 * @param submissionId - The submission id.
 * @returns A promise resolving once the submission is deleted.
 */
export function deleteSubmission(submissionId: string) {
  return api.delete('/submission/{submissionId}', { path: { submissionId } });
}

/**
 * Gets a submission.
 * @param submissionId - The submission id.
 * @returns A promise resolving to the submission.
 */
export function getSubmission(submissionId: string) {
  return api.get('/submission/{submissionId}', { path: { submissionId } });
}

/**
 * Gets one page of submissions, newest first.
 * @param query - The 1-based page number and the page size.
 * @param signal - Aborts the request when signalled.
 * @returns A promise resolving to the page of submissions and the total number of submissions.
 */
export function listSubmissions(query: QueryParams<'listSubmissions'>, signal?: AbortSignal) {
  return api.get('/submission', { query, signal });
}
