import { unitOfWork } from '#src/db/unitOfWork';
import { createUser, updateUser } from '#src/domains/user';
import { Problem } from '#src/utils/index';

import type { TokenPayload, User } from '#types';

/**
 * An equivalent User model object without timestamp information.
 */
export interface JwtUser {
  bceidBusinessName?: string | null;
  email: string | null;
  firstName: string | null;
  fullName: string | null;
  idp: string | null;
  lastName: string | null;
  sub: string;
}

/**
 * Transforms JWT payload contents into a User Model object
 * Checks IDIR/BCeID keys first, fallbacks are for BCSC.
 * @param token - The decoded JWT payload.
 * @returns An equivalent User model object.
 * @throws {@link Problem} 403 if the token has neither a `sub` nor a `preferred_username` claim.
 */
const _tokenToUser = (token: TokenPayload): JwtUser => {
  const sub = token.sub ? token.sub : token.preferred_username;
  // 403, not 401: the token is valid, and signing in again would only issue another token without a subject.
  if (!sub) throw new Problem(403, { detail: 'Authentication token has neither a sub nor a preferred_username claim' });

  // Missing claims must be null like the database columns, or updateUser sees a change on every new token.
  return {
    bceidBusinessName: token.bceid_business_name ?? null,
    sub,
    firstName: token.given_name ?? token.given_names ?? null,
    fullName: token.name ?? token.display_name ?? null,
    lastName: token.family_name ?? null,
    email: token.email ?? null,
    idp: token.identity_provider ?? null
  };
};

/**
 * Parse the user token and update the user table if necessary.
 * @param token - The decoded JWT token payload.
 * @returns A Promise that resolves to the logged in user.
 */
export const loginService = async (token: TokenPayload): Promise<User> => {
  return await unitOfWork.execute(async ({ identityProvider, user }) => {
    const newUser = _tokenToUser(token);

    const oldUser = await user.findBySub(newUser.sub);

    return oldUser
      ? await updateUser({ identityProvider, user }, oldUser.id, newUser)
      : await createUser({ identityProvider, user }, newUser);
  });
};
