import { WritableRepository } from './writable.ts';

import type { Database } from '#src/db/database';

export class IdentityProviderRepository extends WritableRepository<'identityProvider'> {
  constructor(db: Database, principal: string) {
    super(db, 'identityProvider', principal);
  }
}
