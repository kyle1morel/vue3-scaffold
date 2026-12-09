import { api } from './apiClient';

import type { RequestBody } from '@/types';

/**
 * Gets the logged in user, which also records their login in the API.
 * @returns A promise resolving to the current user.
 */
export function getCurrentUser() {
  return api.get('/user/me');
}

/**
 * Searches users using the supplied filters.
 * @param body - Optional search criteria.
 * @returns A promise resolving to matching users.
 */
export function searchUsers(body: RequestBody<'searchUsers'>) {
  return api.post('/user/search', { body });
}
