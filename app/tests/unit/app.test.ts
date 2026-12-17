import express from 'express';
import request from 'supertest';

import app, { errorHandler } from '../../app.ts';
import { state } from '../../state.ts';
import { SDG_LOADERS } from '#src/utils/constants';

// Mocks

const { mockLog } = vi.hoisted(() => {
  // app.ts builds its CSP from this when imported.
  process.env.FRONTEND_OIDC_AUTHORITY ??= 'https://idp.example.com/auth';
  return { mockLog: { error: vi.fn() } };
});

vi.mock('#src/utils/log', () => ({
  getLogger: () => mockLog,
  httpLogger: vi.fn()
}));

vi.mock('#src/routes/index', async () => ({
  default: (await import('express')).Router()
}));

// Fixtures

const internalError = new Error('Invalid `prisma.user.findMany()` invocation: connection refused');

// Mount

function createTestApp(thrown: Error = internalError) {
  const testApp = express();
  testApp.use(express.json());
  testApp.post('/test', () => {
    throw thrown;
  });
  testApp.use(errorHandler);
  return testApp;
}

beforeEach(() => {
  vi.clearAllMocks();
});

// Tests

describe('app', () => {
  it('gives the frontend the SDG loader and lets the page load it', async () => {
    state.ready = true;

    const response = await request(app).get('/config');
    const policy = Object.fromEntries(
      response.headers['content-security-policy']!.split(';').map((directive) => {
        const [name, ...sources] = directive.split(' ');
        return [name, sources];
      })
    );

    expect(response.body.sdgLoader).toEqual(SDG_LOADERS.test);
    expect(policy['script-src']).toContain(new URL(SDG_LOADERS.test.src).origin);
    expect(policy['connect-src']).toEqual([
      "'self'",
      new URL(process.env.FRONTEND_OIDC_AUTHORITY!).origin,
      new URL(SDG_LOADERS.test.src).origin
    ]);
  });
});

describe('errorHandler', () => {
  it('returns a generic 500 for an unknown error and logs the original', async () => {
    const response = await request(createTestApp()).post('/test');

    expect(response.status).toBe(500);
    expect(response.body.title).toBe('Internal Server Error');
    expect(response.body.detail).toBeUndefined();
    expect(JSON.stringify(response.body)).not.toContain('prisma');
    expect(mockLog.error).toHaveBeenCalledTimes(1);
    expect(mockLog.error).toHaveBeenCalledWith(internalError);
  });

  it('keeps the status of a client error from express but not its message', async () => {
    const response = await request(createTestApp())
      .post('/test')
      .set('Content-Type', 'application/json')
      .send('{"broken":');

    expect(response.status).toBe(400);
    expect(response.body.title).toBe('Bad Request');
    expect(response.body.detail).toBeUndefined();
    expect(mockLog.error).not.toHaveBeenCalled();
  });

  it('returns 500 for an error whose status has no standard text', async () => {
    const error = Object.assign(new Error('Client Closed Request'), { status: 499 });

    const response = await request(createTestApp(error)).post('/test');

    expect(response.status).toBe(500);
    expect(response.body.title).toBe('Internal Server Error');
    expect(mockLog.error).toHaveBeenCalledTimes(1);
    expect(mockLog.error).toHaveBeenCalledWith(error);
  });
});
