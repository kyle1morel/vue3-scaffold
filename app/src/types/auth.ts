import type { JWTPayload } from 'jose';

/**
 * The claims of a verified access token that the app reads.
 * The claims differ by identity provider, so all but `identity_provider` may be missing.
 */
export interface TokenPayload extends JWTPayload {
  bceid_business_name?: string;
  display_name?: string;
  email?: string;
  family_name?: string;
  given_name?: string;
  given_names?: string;
  identity_provider: string;
  name?: string;
  preferred_username?: string;
}

export interface IdpAttributes {
  idp: string;
  kind: string;
  username: string;
}
