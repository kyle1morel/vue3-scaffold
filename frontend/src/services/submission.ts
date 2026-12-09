import { api } from './apiClient';
import { createRouteBuilder } from './routeBuilder';

import type { QueryParams, RequestBody, ResponseBody } from '@/types';

/**
 * Base route builder and endpoint definitions for this resource.
 * Routes should be referenced through this object rather than
 * constructing endpoint paths directly within service methods.
 */
const submissionRoute = createRouteBuilder('submission');

const submissionRoutes = {
  byId: (submissionId: string) => submissionRoute(submissionId),
  root: () => submissionRoute()
} as const;

/**
 * Saves a demo form submission.
 * @param req - The submitted form values.
 * @returns A promise resolving to the saved submission.
 */
export function createSubmission(req: RequestBody<'createSubmission'>): Promise<ResponseBody<'createSubmission'>> {
  return api.post(submissionRoutes.root(), req);
}

/**
 * Soft deletes a submission.
 * @param submissionId - The submission id.
 * @returns A promise resolving once the submission is deleted.
 */
export function deleteSubmission(submissionId: string): Promise<ResponseBody<'deleteSubmission'>> {
  return api.delete(submissionRoutes.byId(submissionId));
}

/**
 * Gets a submission.
 * @param submissionId - The submission id.
 * @returns A promise resolving to the submission.
 */
export function getSubmission(submissionId: string): Promise<ResponseBody<'getSubmission'>> {
  return api.get(submissionRoutes.byId(submissionId));
}

/**
 * Gets one page of submissions, newest first.
 * @param params - The 1-based page number and the page size.
 * @param signal - Aborts the request when signalled.
 * @returns A promise resolving to the page of submissions and the total number of submissions.
 */
export function listSubmissions(
  params: QueryParams<'listSubmissions'>,
  signal?: AbortSignal
): Promise<ResponseBody<'listSubmissions'>> {
  return api.get(submissionRoutes.root(), { params, signal });
}
