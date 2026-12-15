import { useTestDatabase } from '#tests/helpers/testDatabase';
import { newUser } from '#tests/helpers/rows';
import { IdentityProviderRepository, UserRepository } from '#src/repositories/index';
import { SYSTEM_ID } from '#src/utils/constants';

const database = useTestDatabase();

const users = () => new UserRepository(database.db, 'principal-id');

describe('UserRepository', () => {
  describe('findById', () => {
    it('finds the user with the id', async () => {
      const created = await users().create(newUser());

      expect(await users().findById(created.id)).toEqual(created);
    });
  });

  describe('findBySub', () => {
    it('finds the user with the sub', async () => {
      const created = await users().create(newUser());

      expect(await users().findBySub(created.sub)).toEqual(created);
    });
  });

  describe('search', () => {
    beforeEach(async () => {
      const identityProviders = new IdentityProviderRepository(database.db, 'principal-id');
      await identityProviders.create({ idp: 'azureidir' });
      await identityProviders.create({ idp: 'bceidbusiness' });
    });

    const ids = (rows: { id: string }[]) => rows.map((row) => row.id).sort();

    it('returns every user but the system user', async () => {
      const john = await users().create(newUser());

      expect(ids(await users().search({}))).toEqual([john.id]);
      expect(await users().findById(SYSTEM_ID)).not.toBeNull();
    });

    it('matches any of the ids', async () => {
      const a = await users().create(newUser());
      const b = await users().create(newUser());
      await users().create(newUser());

      expect(ids(await users().search({ id: [a.id, b.id] }))).toEqual(ids([a, b]));
    });

    it('matches nothing for an empty list of ids', async () => {
      await users().create(newUser());

      expect(await users().search({ id: [] })).toEqual([]);
    });

    it('matches any of the identity providers, ignoring case', async () => {
      const idir = await users().create(newUser({ idp: 'azureidir' }));
      const bceid = await users().create(newUser({ idp: 'bceidbusiness' }));
      await users().create(newUser());

      expect(ids(await users().search({ idp: ['AzureIDIR'] }))).toEqual([idir.id]);
      expect(ids(await users().search({ idp: ['azureidir', 'BCEIDBUSINESS'] }))).toEqual(ids([idir, bceid]));
    });

    it.each(['sub', 'email', 'firstName', 'fullName', 'lastName'] as const)(
      'matches a %s that contains the text, ignoring case',
      async (field) => {
        const match = await users().create(newUser({ [field]: 'Alice Smith' }));
        await users().create(newUser({ [field]: 'Bob Jones' }));

        expect(ids(await users().search({ [field]: 'ICE s' }))).toEqual([match.id]);
      }
    );

    it.each(['sub', 'email', 'firstName', 'fullName', 'lastName'] as const)(
      'matches wildcard characters in a %s as text',
      async (field) => {
        const underscore = await users().create(newUser({ [field]: 'jane_doe' }));
        const percent = await users().create(newUser({ [field]: '100%' }));
        const backslash = await users().create(newUser({ [field]: String.raw`back\slash` }));
        await users().create(newUser({ [field]: 'janeXdoe 1000' }));

        expect(ids(await users().search({ [field]: 'jane_doe' }))).toEqual([underscore.id]);
        expect(ids(await users().search({ [field]: '%' }))).toEqual([percent.id]);
        expect(ids(await users().search({ [field]: '\\' }))).toEqual([backslash.id]);
      }
    );

    it.each([true, false])('matches the active status %s', async (active) => {
      const match = await users().create(newUser({ active }));
      await users().create(newUser({ active: !active }));

      expect(ids(await users().search({ active }))).toEqual([match.id]);
    });

    it('matches every given parameter', async () => {
      const match = await users().create(newUser({ idp: 'azureidir', lastName: 'Lee', active: true }));
      await users().create(newUser({ idp: 'azureidir', lastName: 'Lee', active: false }));
      await users().create(newUser({ idp: 'bceidbusiness', lastName: 'Lee', active: true }));

      expect(ids(await users().search({ idp: ['azureidir'], lastName: 'lee', active: true }))).toEqual([match.id]);
    });
  });
});
