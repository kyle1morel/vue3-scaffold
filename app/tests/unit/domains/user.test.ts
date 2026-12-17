import { mockReset } from 'vitest-mock-extended';

import { TEST_IDIR_USER_1 } from '#tests/unit/data/index';
import { mockRepos } from '#tests/__mocks__/unitOfWorkMock';
import { createUser, updateUser } from '#src/domains/user';
import { IdentityProviderKind } from '#src/utils/enums';

import type { JwtUser } from '#src/services/login';

// The claims of a token that match TEST_IDIR_USER_1
const TEST_JWT_USER: JwtUser = {
  bceidBusinessName: TEST_IDIR_USER_1.bceidBusinessName,
  email: TEST_IDIR_USER_1.email,
  firstName: TEST_IDIR_USER_1.firstName,
  fullName: TEST_IDIR_USER_1.fullName,
  idp: TEST_IDIR_USER_1.idp,
  lastName: TEST_IDIR_USER_1.lastName,
  sub: TEST_IDIR_USER_1.sub
};

describe('user domain', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockReset(mockRepos);
  });

  describe('createUser', () => {
    it('should create an active user and their identity provider, unless they exist', async () => {
      mockRepos.user.createIfNotExists.mockResolvedValue(TEST_IDIR_USER_1 as never);

      const result = await createUser(mockRepos, TEST_JWT_USER);

      expect(result).toEqual(TEST_IDIR_USER_1);
      expect(mockRepos.identityProvider.createIfNotExists).toHaveBeenCalledTimes(1);
      expect(mockRepos.identityProvider.createIfNotExists).toHaveBeenCalledWith(
        { idp: IdentityProviderKind.AZUREIDIR },
        { idp: IdentityProviderKind.AZUREIDIR }
      );
      expect(mockRepos.user.createIfNotExists).toHaveBeenCalledTimes(1);
      expect(mockRepos.user.createIfNotExists).toHaveBeenCalledWith(
        { sub: TEST_JWT_USER.sub },
        { ...TEST_JWT_USER, id: expect.any(String), active: true }
      );
    });

    it('should not create identity provider if idp is not provided', async () => {
      mockRepos.user.createIfNotExists.mockResolvedValue({ ...TEST_IDIR_USER_1, idp: null } as never);

      await createUser(mockRepos, { ...TEST_JWT_USER, idp: null });

      expect(mockRepos.identityProvider.createIfNotExists).not.toHaveBeenCalled();
    });
  });

  describe('updateUser', () => {
    it('should return existing user when no changes detected', async () => {
      mockRepos.user.findById.mockResolvedValue(TEST_IDIR_USER_1 as never);

      const result = await updateUser(mockRepos, TEST_IDIR_USER_1.id, TEST_JWT_USER);

      expect(result).toEqual(TEST_IDIR_USER_1);
      expect(mockRepos.user.update).not.toHaveBeenCalled();
    });

    it('should update only the properties that changed', async () => {
      const changes = { email: 'changed@example.com', fullName: 'Doe, John Changed', lastName: 'Doe Changed' };
      const updatedUser = { ...TEST_IDIR_USER_1, ...changes };
      mockRepos.user.findById.mockResolvedValue(TEST_IDIR_USER_1 as never);
      mockRepos.user.update.mockResolvedValue(updatedUser as never);

      const result = await updateUser(mockRepos, TEST_IDIR_USER_1.id, { ...TEST_JWT_USER, ...changes });

      expect(result).toEqual(updatedUser);
      expect(mockRepos.user.update).toHaveBeenCalledTimes(1);
      expect(mockRepos.user.update).toHaveBeenCalledWith({ id: TEST_IDIR_USER_1.id }, changes);
    });

    it('should not change active status, so a deactivated user stays deactivated', async () => {
      const oldUser = { ...TEST_IDIR_USER_1, active: false };
      mockRepos.user.findById.mockResolvedValue(oldUser as never);

      const result = await updateUser(mockRepos, TEST_IDIR_USER_1.id, TEST_JWT_USER);

      expect(result).toEqual(oldUser);
      expect(mockRepos.user.update).not.toHaveBeenCalled();
    });

    it('should create identity provider if idp is provided and does not exist when updating', async () => {
      mockRepos.user.findById.mockResolvedValue({ ...TEST_IDIR_USER_1, idp: null } as never);
      mockRepos.user.update.mockResolvedValue(TEST_IDIR_USER_1 as never);

      await updateUser(mockRepos, TEST_IDIR_USER_1.id, TEST_JWT_USER);

      expect(mockRepos.identityProvider.createIfNotExists).toHaveBeenCalledTimes(1);
      expect(mockRepos.identityProvider.createIfNotExists).toHaveBeenCalledWith(
        { idp: IdentityProviderKind.AZUREIDIR },
        { idp: IdentityProviderKind.AZUREIDIR }
      );
      expect(mockRepos.user.update).toHaveBeenCalledTimes(1);
      expect(mockRepos.user.update).toHaveBeenCalledWith(
        { id: TEST_IDIR_USER_1.id },
        { idp: IdentityProviderKind.AZUREIDIR }
      );
    });

    it('should throw 404 when user not found', async () => {
      mockRepos.user.findById.mockResolvedValue(null as never);

      await expect(updateUser(mockRepos, 'nonexistent-user-id', TEST_JWT_USER)).rejects.toMatchObject({ status: 404 });
    });
  });
});
