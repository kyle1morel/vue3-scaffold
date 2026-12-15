import { randomUUID } from 'node:crypto';

import type { CreateData } from '#src/repositories/index';

/**
 * Builds a submission to insert, with a new id.
 * @param values - Values to use instead of the defaults.
 * @returns The submission.
 */
export const newSubmission = (values: Partial<CreateData<'submission'>> = {}): CreateData<'submission'> => ({
  id: randomUUID(),
  firstName: 'Jane',
  email: 'jane.doe@example.com',
  province: 'BC',
  contactMethod: 'email',
  ...values
});

/**
 * Builds a user to insert, with a new id and sub and no identity provider.
 * @param values - Values to use instead of the defaults.
 * @returns The user.
 */
export const newUser = (values: Partial<CreateData<'user'>> = {}): CreateData<'user'> => ({
  id: randomUUID(),
  sub: randomUUID(),
  firstName: 'John',
  lastName: 'Doe',
  fullName: 'Doe, John',
  email: 'john.doe@example.com',
  active: true,
  ...values
});
