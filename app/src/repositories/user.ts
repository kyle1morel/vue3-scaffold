import { WritableRepository } from './writable.ts';
import { containsPattern } from '#src/db/utils/containsPattern';
import { SYSTEM_ID } from '#src/utils/constants';

import type { Database } from '#src/db/client';
import type { UserSearchParameters } from '#types';

export class UserRepository extends WritableRepository<'user'> {
  constructor(db: Database, principal: string) {
    super(db, 'user', principal);
  }

  public async findById(id: string) {
    return await this.findUnique({ id });
  }

  public async findBySub(sub: string) {
    return await this.findUnique({ sub });
  }

  public async search(params: UserSearchParameters) {
    const { id, idp, sub, email, firstName, fullName, lastName, active } = params;

    return await this.findMany((users) =>
      users.where((eb) =>
        eb.and([
          eb('id', '!=', SYSTEM_ID),
          ...(id ? [eb('id', 'in', id)] : []),
          ...(idp
            ? [
                eb(
                  eb.fn<string>('lower', ['idp']),
                  'in',
                  idp.map((name) => name.toLowerCase())
                )
              ]
            : []),
          ...(sub === undefined ? [] : [eb('sub', 'ilike', containsPattern(sub))]),
          ...(email === undefined ? [] : [eb('email', 'ilike', containsPattern(email))]),
          ...(firstName === undefined ? [] : [eb('firstName', 'ilike', containsPattern(firstName))]),
          ...(fullName === undefined ? [] : [eb('fullName', 'ilike', containsPattern(fullName))]),
          ...(lastName === undefined ? [] : [eb('lastName', 'ilike', containsPattern(lastName))]),
          ...(active === undefined ? [] : [eb('active', '=', active)])
        ])
      )
    );
  }
}
