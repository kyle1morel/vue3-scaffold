import { prismaTxMock } from '#tests/__mocks__/prismaMock';
import { IdentityProviderRepository } from '#src/repositories/identityProvider';

// Construct the real repo
const makeRepo = () => new IdentityProviderRepository(prismaTxMock, 'principal-id');

describe('IdentityProviderRepository', () => {
  describe('search', () => {
    it('makes repo', () => {
      const repo = makeRepo();

      expect(repo).toBeInstanceOf(IdentityProviderRepository);
    });
  });

  describe('delete', () => {
    it('hard deletes, as identity providers are not soft deleted', async () => {
      await makeRepo().delete({ idp: 'idir' });

      expect(prismaTxMock.identity_provider.delete).toHaveBeenCalledTimes(1);
      expect(prismaTxMock.identity_provider.delete).toHaveBeenCalledWith({
        where: { idp: 'idir' },
        includeDeleted: true
      });
      expect(prismaTxMock.identity_provider.update).not.toHaveBeenCalled();
    });
  });
});
