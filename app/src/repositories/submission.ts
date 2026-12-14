import { WritableRepository } from './writable.ts';

import type { Database } from '#src/db/client';

export class SubmissionRepository extends WritableRepository<'submission'> {
  constructor(db: Database, principal: string) {
    super(db, 'submission', principal);
  }
}
