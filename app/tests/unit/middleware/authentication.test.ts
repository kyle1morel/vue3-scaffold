import { errors, jwtVerify } from 'jose';

import {
  getLoggedInUser,
  getVerifiedPayload,
  hasAuthentication,
  jwtPayloadCache,
  userCache
} from '#src/middleware/authentication';
import * as oidcProviders from '#src/middleware/providers/oidc';
import { loginService } from '#src/services/login';
import { AuthType, IdentityProviderKind } from '#src/utils/enums';
import { Problem } from '#src/utils/index';

import type { NextFunction, Request, Response } from 'express';

const AUDIENCE = 'vue3-scaffold-test';
const AUTHORITY = 'https://auth.example.com';

vi.stubEnv('SERVER_OIDC_AUDIENCE', AUDIENCE);
vi.stubEnv('SERVER_OIDC_AUTHORITY', AUTHORITY);

// Keeps jose's real error classes, so the tests can throw what jwtVerify throws.
vi.mock('jose', async (importOriginal) => ({
  ...(await importOriginal<typeof import('jose')>()),
  jwtVerify: vi.fn()
}));

vi.mock('#src/utils/log', () => ({
  getLogger: () => ({ error: vi.fn() })
}));

vi.mock('#src/middleware/providers/oidc', () => ({
  getAuthHeader: vi.fn(),
  getBearerToken: vi.fn(),
  getJwks: vi.fn(),
  setAuthHeader: vi.fn()
}));

vi.mock('#src/services/login', () => ({
  loginService: vi.fn()
}));

describe('authentication middleware', () => {
  const mockedJwtVerify = vi.mocked(jwtVerify);
  const mockedGetAuthHeader = vi.mocked(oidcProviders.getAuthHeader);
  const mockedGetBearerToken = vi.mocked(oidcProviders.getBearerToken);
  const mockedGetJwks = vi.mocked(oidcProviders.getJwks);
  const mockedSetAuthHeader = vi.mocked(oidcProviders.setAuthHeader);
  const mockedLogin = vi.mocked(loginService);

  beforeEach(() => {
    vi.clearAllMocks();
    jwtPayloadCache.clear();
    userCache.clear();
  });

  describe('hasAuthentication', () => {
    let req: Partial<Request>;
    let res: Partial<Response>;
    let next: NextFunction;

    beforeEach(() => {
      req = { originalUrl: '/test' };
      res = {
        locals: {}
      };
      next = vi.fn();
    });

    it('sets currentContext to NONE and calls next if no authorization header is present', async () => {
      mockedGetAuthHeader.mockReturnValue(undefined);

      const middleware = hasAuthentication();
      await middleware(req as Request, res as Response, next);

      expect(res.locals?.currentContext).toEqual({
        authType: AuthType.NONE
      });
      expect(next).toHaveBeenCalledWith();
    });

    it('sets currentContext to BEARER, performs login, and calls next if token is valid', async () => {
      const token = 'valid.token.here';
      const payload = { sub: 'user123', exp: 9999999999, identity_provider: IdentityProviderKind.AZUREIDIR };
      const user = { id: 'db-user-id', active: true };

      mockedGetAuthHeader.mockReturnValue(`Bearer ${token}`);
      mockedGetBearerToken.mockReturnValue(token);

      jwtPayloadCache.set(token, payload);
      mockedLogin.mockResolvedValue(user as never);

      const middleware = hasAuthentication();
      await middleware(req as Request, res as Response, next);

      expect(res.locals?.currentContext).toEqual({
        authType: AuthType.BEARER,
        bearerToken: token,
        tokenPayload: payload,
        userId: user.id
      });
      expect(mockedLogin).toHaveBeenCalledTimes(1);
      expect(next).toHaveBeenCalledWith();
    });

    it('passes a 500 Problem to next if user login fails to return an id', async () => {
      const token = 'valid.token.here';

      mockedGetAuthHeader.mockReturnValue(`Bearer ${token}`);
      mockedGetBearerToken.mockReturnValue(token);
      jwtPayloadCache.set(token, { sub: 'user123', identity_provider: IdentityProviderKind.AZUREIDIR });
      mockedLogin.mockResolvedValue(null as never);

      const middleware = hasAuthentication();
      await middleware(req as Request, res as Response, next);

      expect(next).toHaveBeenCalledWith(expect.any(Problem));
      expect(next).toHaveBeenCalledWith(expect.objectContaining({ status: 500, detail: 'Failed to log user in' }));
    });

    it('passes a 403 Problem to next if the user is deactivated', async () => {
      const token = 'valid.token.here';

      mockedGetAuthHeader.mockReturnValue(`Bearer ${token}`);
      mockedGetBearerToken.mockReturnValue(token);
      jwtPayloadCache.set(token, { sub: 'user123', identity_provider: IdentityProviderKind.AZUREIDIR });
      mockedLogin.mockResolvedValue({ id: 'db-user-id', active: false } as never);

      const middleware = hasAuthentication();
      await middleware(req as Request, res as Response, next);

      expect(next).toHaveBeenCalledWith(expect.objectContaining({ status: 403, detail: 'User is deactivated' }));
      expect(res.locals?.currentContext).toBeUndefined();
    });

    it('passes a Problem directly to next if an underlying function throws a Problem', async () => {
      const expectedProblem = new Problem(401, { detail: 'Token invalid' });

      mockedGetAuthHeader.mockReturnValue('Bearer invalid');
      mockedGetBearerToken.mockImplementation(() => {
        throw expectedProblem;
      });

      const middleware = hasAuthentication();
      await middleware(req as Request, res as Response, next);

      expect(next).toHaveBeenCalledWith(expectedProblem);
    });

    it('wraps a standard Error in a generic 500 Problem, logs the real error, and passes it to next', async () => {
      mockedGetAuthHeader.mockImplementation(() => {
        throw new Error('Unexpected catastrophic failure');
      });

      const middleware = hasAuthentication();
      await middleware(req as Request, res as Response, next);

      expect(next).toHaveBeenCalledWith(expect.any(Problem));
      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 500,
          detail: 'An unexpected internal server error occurred during authentication'
        })
      );
    });

    it('wraps a non-Error exception in a generic 500 Problem, logs the real error, and passes it to next', async () => {
      mockedGetAuthHeader.mockImplementation(() => {
        throw 'A completely unexpected string exception'; // nosonar
      });

      const middleware = hasAuthentication();
      await middleware(req as Request, res as Response, next);

      expect(next).toHaveBeenCalledWith(expect.any(Problem));
      expect(next).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 500,
          detail: 'An unexpected internal server error occurred during authentication'
        })
      );
    });
  });

  describe('getLoggedInUser', () => {
    const user = { id: 'db-user-id', active: true };
    const payload = {
      sub: 'user123',
      exp: Math.floor(Date.now() / 1000) + 3600,
      identity_provider: IdentityProviderKind.AZUREIDIR
    };

    it('logs in once per token and reuses the result', async () => {
      mockedLogin.mockResolvedValue(user as never);

      expect(await getLoggedInUser('token-a', payload)).toEqual(user);
      expect(await getLoggedInUser('token-a', payload)).toEqual(user);
      expect(mockedLogin).toHaveBeenCalledTimes(1);
    });

    it('shares one login across concurrent requests with the same token', async () => {
      mockedLogin.mockResolvedValue(user as never);

      await Promise.all([getLoggedInUser('token-a', payload), getLoggedInUser('token-a', payload)]);

      expect(mockedLogin).toHaveBeenCalledTimes(1);
    });

    it('logs in again for a different token', async () => {
      mockedLogin.mockResolvedValue(user as never);

      await getLoggedInUser('token-a', payload);
      await getLoggedInUser('token-b', payload);

      expect(mockedLogin).toHaveBeenCalledTimes(2);
    });

    it('does not cache a failed login, so the next request retries', async () => {
      mockedLogin.mockRejectedValueOnce(new Error('db down')).mockResolvedValueOnce(user as never);

      await expect(getLoggedInUser('token-a', payload)).rejects.toThrow('db down');
      expect(await getLoggedInUser('token-a', payload)).toEqual(user);
      expect(mockedLogin).toHaveBeenCalledTimes(2);
    });

    it('does not cache the login if the token has no expiration', async () => {
      const noExpPayload = { sub: 'user123', identity_provider: IdentityProviderKind.AZUREIDIR };
      mockedLogin.mockResolvedValue(user as never);

      await getLoggedInUser('token-a', noExpPayload);
      await getLoggedInUser('token-a', noExpPayload);

      expect(mockedLogin).toHaveBeenCalledTimes(2);
    });
  });

  describe('getVerifiedPayload', () => {
    const jwks = vi.fn();
    let req: Partial<Request>;
    let res: Partial<Response>;

    beforeEach(() => {
      req = { originalUrl: '/test' };
      res = { set: vi.fn() };
      mockedGetJwks.mockResolvedValue(jwks);
    });

    it('returns the cached payload directly and skips verification if token is in cache', async () => {
      const token = 'cached-token';
      const cachedPayload = { sub: 'user-123', identity_provider: IdentityProviderKind.AZUREIDIR };

      jwtPayloadCache.set(token, cachedPayload);

      const result = await getVerifiedPayload(token, req as Request, res as Response);

      expect(result).toEqual(cachedPayload);
      expect(mockedGetJwks).not.toHaveBeenCalled();
      expect(mockedJwtVerify).not.toHaveBeenCalled();
    });

    it('returns the payload and caches it if verification succeeds and expiration is in the future', async () => {
      const token = 'fresh-token';
      const futureExp = Math.floor(Date.now() / 1000) + 3600;
      const validPayload = { sub: 'user-456', exp: futureExp };

      mockedJwtVerify.mockResolvedValue({ payload: validPayload, protectedHeader: { alg: 'RS256' } } as never);

      const result = await getVerifiedPayload(token, req as Request, res as Response);

      expect(result).toEqual(validPayload);
      expect(jwtPayloadCache.has(token)).toBe(true);
      expect(jwtPayloadCache.get(token)).toEqual(validPayload);
      expect(mockedJwtVerify).toHaveBeenCalledTimes(1);
      expect(mockedJwtVerify).toHaveBeenCalledWith(token, jwks, {
        algorithms: ['RS256'],
        audience: AUDIENCE,
        issuer: AUTHORITY
      });
    });

    it('returns the payload but does not cache it if expiration is in the past', async () => {
      const token = 'no-cache-token';
      const pastExp = Math.floor(Date.now() / 1000) - 3600;
      const invalidPayload = { sub: 'user-789', exp: pastExp };

      mockedJwtVerify.mockResolvedValue({ payload: invalidPayload, protectedHeader: { alg: 'RS256' } } as never);

      const result = await getVerifiedPayload(token, req as Request, res as Response);

      expect(result).toEqual(invalidPayload);
      expect(jwtPayloadCache.has(token)).toBe(false);
    });

    it('returns the payload but does not cache it if expiration is missing entirely', async () => {
      const token = 'no-exp-token';
      const noExpPayload = { sub: 'user-789' };

      mockedJwtVerify.mockResolvedValue({ payload: noExpPayload, protectedHeader: { alg: 'RS256' } } as never);

      const result = await getVerifiedPayload(token, req as Request, res as Response);

      expect(result).toEqual(noExpPayload);
      expect(jwtPayloadCache.has(token)).toBe(false);
    });

    it('rethrows a failure to set up the key set, so it is reported as a server error', async () => {
      const error = new Error('Failed to load OIDC Provider configuration: 503 Service Unavailable');
      mockedGetJwks.mockRejectedValue(error);

      await expect(getVerifiedPayload('any-token', req as Request, res as Response)).rejects.toBe(error);
      expect(mockedJwtVerify).not.toHaveBeenCalled();
      expect(mockedSetAuthHeader).not.toHaveBeenCalled();
    });

    it.each([
      ['the token is not a compact JWS', new errors.JWSInvalid('Invalid Compact JWS')],
      ['the claims set is not a JSON object', new errors.JWTInvalid('JWT Claims Set must be a top-level JSON object')]
    ])('throws a 401 malformed Problem if %s', async (_case, error) => {
      mockedJwtVerify.mockRejectedValue(error);

      const action = getVerifiedPayload('malformed-token', req as Request, res as Response);

      await expect(action).rejects.toThrow(Problem);
      await expect(action).rejects.toMatchObject({
        status: 401,
        detail: 'Malformed authentication token',
        instance: '/test'
      });
      expect(mockedSetAuthHeader).toHaveBeenCalledTimes(1);
      expect(mockedSetAuthHeader).toHaveBeenCalledWith(res, { realm: AUDIENCE, error: 'invalid_token' });
    });

    it.each([
      ['the token has expired', new errors.JWTExpired('"exp" claim timestamp check failed', {}, 'exp')],
      ['a claim does not match', new errors.JWTClaimValidationFailed('unexpected "aud" claim value', {}, 'aud')],
      ['the signature does not verify', new errors.JWSSignatureVerificationFailed()],
      ['the key set has no key for the token', new errors.JWKSNoMatchingKey()],
      ['the key set cannot be fetched', new TypeError('fetch failed')]
    ])('throws a 401 invalid Problem if %s', async (_case, error) => {
      mockedJwtVerify.mockRejectedValue(error);

      const action = getVerifiedPayload('invalid-token', req as Request, res as Response);

      await expect(action).rejects.toThrow(Problem);
      await expect(action).rejects.toMatchObject({
        status: 401,
        detail: 'Invalid or expired authentication token',
        instance: '/test'
      });
      expect(mockedSetAuthHeader).toHaveBeenCalledTimes(1);
      expect(mockedSetAuthHeader).toHaveBeenCalledWith(res, { realm: AUDIENCE, error: 'invalid_token' });
      expect(jwtPayloadCache.has('invalid-token')).toBe(false);
    });
  });
});
