import { existsSync, readFileSync, statSync } from 'node:fs';

import { SDG_LOADERS } from '#src/utils/constants';
import { AuthType, IdentityProviderKind } from '#src/utils/enums';
import * as utils from '#src/utils/utils';

import type { TokenPayload } from '#types';
import type { Mock } from 'vitest';

vi.mock('node:fs', () => ({
  existsSync: vi.fn(),
  readFileSync: vi.fn(),
  statSync: vi.fn()
}));

const { mockLog } = vi.hoisted(() => ({ mockLog: { warn: vi.fn() } }));

vi.mock('#src/utils/log', () => ({
  getLogger: () => mockLog
}));

const TOKEN_PAYLOAD: TokenPayload = {
  sub: '12345678-90ab-cdef-1234-567890abcdef',
  identity_provider: 'azureidir',
  idir_username: 'alice.smith',
  email: 'alice.smith@example.com',
  given_name: 'Alice',
  family_name: 'Smith',
  exp: Math.floor(Date.now() / 1000) + 3600,
  iat: Math.floor(Date.now() / 1000)
};

const CURRENT_CONTEXT = {
  authType: AuthType.BEARER,
  bearerToken: 'some-bearer-token',
  tokenPayload: TOKEN_PAYLOAD,
  userId: '12345678-90ab-cdef-1234-567890abcdef'
};

const IDP_LIST = [
  {
    idp: IdentityProviderKind.AZUREIDIR,
    kind: 'azureidir',
    username: 'idir_username'
  },
  {
    idp: IdentityProviderKind.BCEID,
    kind: 'bceidbasic',
    username: 'bceid_username'
  },
  {
    idp: IdentityProviderKind.BCEIDBUSINESS,
    kind: 'bceidbusiness',
    username: 'bceid_username'
  }
];

describe('utils', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    (existsSync as Mock).mockReset();
    (readFileSync as Mock).mockReset();
    (statSync as Mock).mockReset();
  });

  describe('getGitRevision', () => {
    const mockStat = (isFile: boolean) => ({
      isFile: () => isFile
    });

    it('returns the GIT_COMMIT environment variable if set', () => {
      process.env.GIT_COMMIT = 'envhash123';
      expect(utils.getGitRevision()).toBe('envhash123');
      delete process.env.GIT_COMMIT;
    });

    it('returns the HEAD hash if HEAD is detached', () => {
      (existsSync as Mock).mockImplementation((path: string) => {
        // .git and HEAD exist
        return path.endsWith('.git') || path.endsWith('HEAD');
      });
      (statSync as Mock).mockReturnValue(mockStat(false)); // .git is a directory
      (readFileSync as Mock).mockImplementation((path: string) => {
        if (path.endsWith('HEAD')) return 'abcdef1234567890\n';
        return '';
      });

      expect(utils.getGitRevision()).toBe('abcdef1234567890');
    });

    it('returns the commit hash from ref file if HEAD points to a ref', () => {
      (existsSync as Mock).mockImplementation((path: string) => {
        // .git, HEAD, and ref exist
        return (
          path.endsWith('.git') ||
          path.endsWith('HEAD') ||
          path.endsWith('refs/heads/main') ||
          path.endsWith(String.raw`refs\heads\main`)
        );
      });
      (statSync as Mock).mockReturnValue(mockStat(false)); // .git is a directory
      (readFileSync as Mock).mockImplementation((path: string) => {
        if (path.endsWith('HEAD')) return 'ref: refs/heads/main\n';
        if (path.endsWith('refs/heads/main') || path.endsWith(String.raw`refs\heads\main`)) return '1234567890abcdef\n';
        return '';
      });

      expect(utils.getGitRevision()).toBe('1234567890abcdef');
    });

    it('returns the commit hash from packed-refs if ref file does not exist', () => {
      (existsSync as Mock).mockImplementation((path: string) => {
        // .git, HEAD, packed-refs exist, but not the ref file
        return path.endsWith('.git') || path.endsWith('HEAD') || path.endsWith('packed-refs');
      });
      (statSync as Mock).mockReturnValue(mockStat(false)); // .git is a directory
      (readFileSync as Mock).mockImplementation((path: string) => {
        if (path.endsWith('HEAD')) return 'ref: refs/heads/main\n';
        if (path.endsWith('packed-refs')) return 'fedcba9876543210 refs/heads/main\n';
        return '';
      });

      expect(utils.getGitRevision()).toBe('fedcba9876543210');
    });

    it('returns undefined if ref file does not exist', () => {
      (existsSync as Mock).mockImplementation((path: string) => {
        // .git, HEAD, packed-refs exist, but not the ref file
        return path.endsWith('.git') || path.endsWith('HEAD') || path.endsWith('packed-refs');
      });
      (statSync as Mock).mockReturnValue(mockStat(false)); // .git is a directory
      (readFileSync as Mock).mockImplementation((path: string) => {
        if (path.endsWith('HEAD')) return 'ref: refs/heads/main\n';
        return '';
      });

      expect(utils.getGitRevision()).toBeUndefined();
    });

    it('returns undefined if .git does not exist', () => {
      (existsSync as Mock).mockReturnValue(false);

      expect(utils.getGitRevision()).toBeUndefined();
    });

    it('returns undefined and logs warning if an error is thrown', () => {
      (existsSync as Mock).mockImplementation(() => {
        throw new Error('fs error');
      });

      expect(utils.getGitRevision()).toBeUndefined();
      expect(mockLog.warn).toHaveBeenCalledTimes(1);
      expect(mockLog.warn).toHaveBeenCalledWith({ function: 'getGitRevision' }, 'fs error');
    });

    it('resolves .git as a file (worktree/submodule) and reads gitdir', () => {
      (existsSync as Mock).mockImplementation((path: string) => {
        // .git file, HEAD, and ref exist
        return (
          path.endsWith('.git') ||
          path.endsWith('HEAD') ||
          path.endsWith('refs/heads/feature') ||
          path.endsWith(String.raw`refs\heads\feature`)
        );
      });
      (statSync as Mock).mockImplementation((path: string) => {
        // .git is a file
        return mockStat(path.endsWith('.git'));
      });
      (readFileSync as Mock).mockImplementation((path: string) => {
        if (path.endsWith('.git')) return 'gitdir: .git/worktrees/feature\n';
        if (path.endsWith('HEAD')) return 'ref: refs/heads/feature\n';
        if (path.endsWith('refs/heads/feature') || path.endsWith(String.raw`refs\heads\feature`))
          return 'cafebabe12345678\n';
        return '';
      });

      expect(utils.getGitRevision()).toBe('cafebabe12345678');
    });
  });

  describe('getIdpAttributesByKind', () => {
    beforeEach(() => {
      (existsSync as Mock).mockReset();
      (readFileSync as Mock).mockReset();
    });

    it('returns the correct IDP config for a given kind', () => {
      (existsSync as Mock).mockReturnValue(true);
      (readFileSync as Mock).mockReturnValue(JSON.stringify(IDP_LIST));

      const result = utils.getIdpAttributesByKind(IdentityProviderKind.AZUREIDIR);

      expect(result).toEqual({
        idp: IdentityProviderKind.AZUREIDIR,
        kind: 'azureidir',
        username: 'idir_username'
      });
    });

    it('returns undefined if the kind is not found', () => {
      (existsSync as Mock).mockReturnValue(true);
      (readFileSync as Mock).mockReturnValue(JSON.stringify(IDP_LIST));

      const result = utils.getIdpAttributesByKind('non-existent-kind' as unknown as IdentityProviderKind);

      expect(result).toBeUndefined();
    });
  });

  describe('getSdgLoader', () => {
    afterEach(() => {
      vi.unstubAllEnvs();
    });

    it.each([
      ['prod', SDG_LOADERS.prod],
      ['dev', SDG_LOADERS.test]
    ])('returns the loader for SERVER_ENV %s', (env, loader) => {
      vi.stubEnv('SERVER_ENV', env);

      expect(utils.getSdgLoader()).toEqual(loader);
    });
  });

  describe('hasIdentity', () => {
    beforeEach(() => {
      (existsSync as Mock).mockReset();
      (readFileSync as Mock).mockReset();
      (existsSync as Mock).mockReturnValue(true);
      (readFileSync as Mock).mockReturnValue(JSON.stringify(IDP_LIST));
    });

    it('returns true when the identity kind matches the current context user identity', () => {
      expect(utils.hasIdentity(IdentityProviderKind.AZUREIDIR, CURRENT_CONTEXT)).toBe(true);
    });

    it('returns false when the identity kind does not match the current context user identity', () => {
      expect(utils.hasIdentity(IdentityProviderKind.BCEID, CURRENT_CONTEXT)).toBe(false);
    });

    it('returns false when the current context token payload is missing', () => {
      const contextWithoutPayload = { ...CURRENT_CONTEXT, tokenPayload: undefined };

      expect(utils.hasIdentity(IdentityProviderKind.AZUREIDIR, contextWithoutPayload)).toBe(false);
    });

    it('returns false when the identity kind is not found in the IDP list', () => {
      expect(utils.hasIdentity('non-existent-kind' as unknown as IdentityProviderKind, CURRENT_CONTEXT)).toBe(false);
    });

    it('returns false when the kind is not configured and the token names no identity provider', () => {
      (readFileSync as Mock).mockReturnValue('[]');
      const contextWithoutIdp = { ...CURRENT_CONTEXT, tokenPayload: { sub: TOKEN_PAYLOAD.sub } as TokenPayload };

      expect(utils.hasIdentity(IdentityProviderKind.AZUREIDIR, contextWithoutIdp)).toBe(false);
    });
  });

  describe('readIdpList', () => {
    beforeEach(() => {
      (existsSync as Mock).mockReset();
      (readFileSync as Mock).mockReset();
    });

    it('prefers override idplist-local.json', () => {
      (existsSync as Mock).mockImplementation((p: string) => ('' + p).endsWith('idplist-local.json'));
      (readFileSync as Mock).mockReturnValueOnce(JSON.stringify([{ idp: 'azureidir' }]));
      expect(utils.readIdpList()).toEqual([{ idp: 'azureidir' }]);
    });

    it('falls back to idplist-default.json', () => {
      (existsSync as Mock).mockImplementation((p: string) => ('' + p).endsWith('idplist-default.json'));
      (readFileSync as Mock).mockReturnValueOnce(JSON.stringify([{ idp: 'github' }]));
      expect(utils.readIdpList()).toEqual([{ idp: 'github' }]);
    });

    it('returns [] when neither exists', () => {
      (existsSync as Mock).mockReturnValueOnce(false);
      expect(utils.readIdpList()).toEqual([]);
    });
  });
});
