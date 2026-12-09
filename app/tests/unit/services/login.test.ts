import { mockReset } from 'vitest-mock-extended';

import { mockRepos } from '#tests/__mocks__/unitOfWorkMock';
import * as userDomain from '#src/domains/user';
import * as loginService from '#src/services/login';
import { IdentityProviderKind } from '#src/utils/enums';
import { Problem } from '#src/utils/index';

import type { TokenPayload } from '#types';

const createUserSpy = vi.spyOn(userDomain, 'createUser');
const updateUserSpy = vi.spyOn(userDomain, 'updateUser');

describe('login service', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockReset(mockRepos);
  });

  describe('loginService', () => {
    it('updates an existing user', async () => {
      const token: TokenPayload = {
        sub: 'existing-sub',
        given_name: 'John',
        family_name: 'Doe',
        email: 'john@example.com',
        identity_provider: IdentityProviderKind.AZUREIDIR
      };

      const mockUser = { id: 'user-1', sub: 'existing-sub' };

      mockRepos.user.findBySub.mockResolvedValueOnce(mockUser as never);
      updateUserSpy.mockResolvedValueOnce(mockUser as never);

      const result = await loginService.loginService(token);

      expect(mockRepos.user.findBySub).toHaveBeenCalledWith('existing-sub');
      expect(updateUserSpy).toHaveBeenCalledWith(
        expect.anything(),
        'user-1',
        expect.objectContaining({ sub: 'existing-sub', firstName: 'John' })
      );
      expect(createUserSpy).not.toHaveBeenCalled();
      expect(result).toStrictEqual(mockUser);
    });

    it('creates a new user if none exists', async () => {
      const token: TokenPayload = {
        sub: 'new-sub',
        given_name: 'Jane',
        family_name: 'Smith',
        email: 'jane@example.com',
        identity_provider: IdentityProviderKind.AZUREIDIR
      };

      const mockNewUser = { id: 'user-2', sub: 'new-sub' };

      mockRepos.user.findBySub.mockResolvedValueOnce(null as never);
      createUserSpy.mockResolvedValueOnce(mockNewUser as never);

      const result = await loginService.loginService(token);

      expect(createUserSpy).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({ sub: 'new-sub', firstName: 'Jane' })
      );
      expect(updateUserSpy).not.toHaveBeenCalled();
      expect(result).toStrictEqual(mockNewUser);
    });

    it('maps missing claims to null', async () => {
      const token: TokenPayload = { sub: 'sparse-sub', identity_provider: IdentityProviderKind.AZUREIDIR };
      const mockUser = { id: 'user-3', sub: 'sparse-sub' };

      mockRepos.user.findBySub.mockResolvedValueOnce(mockUser as never);
      updateUserSpy.mockResolvedValueOnce(mockUser as never);

      await loginService.loginService(token);

      expect(updateUserSpy).toHaveBeenCalledTimes(1);
      expect(updateUserSpy).toHaveBeenCalledWith(expect.anything(), 'user-3', {
        bceidBusinessName: null,
        sub: 'sparse-sub',
        firstName: null,
        fullName: null,
        lastName: null,
        email: null,
        idp: IdentityProviderKind.AZUREIDIR
      });
    });

    it('falls back to preferred_username when the token has no sub', async () => {
      const token: TokenPayload = {
        preferred_username: 'fallback-sub',
        identity_provider: IdentityProviderKind.AZUREIDIR
      };
      const mockUser = { id: 'user-4', sub: 'fallback-sub' };

      mockRepos.user.findBySub.mockResolvedValueOnce(mockUser as never);
      updateUserSpy.mockResolvedValueOnce(mockUser as never);

      await loginService.loginService(token);

      expect(mockRepos.user.findBySub).toHaveBeenCalledTimes(1);
      expect(mockRepos.user.findBySub).toHaveBeenCalledWith('fallback-sub');
    });

    it('rejects a token with neither a sub nor a preferred_username', async () => {
      const token: TokenPayload = { identity_provider: IdentityProviderKind.AZUREIDIR };

      const action = loginService.loginService(token);

      await expect(action).rejects.toThrow(Problem);
      await expect(action).rejects.toMatchObject({
        status: 403,
        detail: 'Authentication token has neither a sub nor a preferred_username claim'
      });
      expect(mockRepos.user.findBySub).not.toHaveBeenCalled();
      expect(createUserSpy).not.toHaveBeenCalled();
    });
  });
});
