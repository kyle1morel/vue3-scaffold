import express from 'express';
import { load } from 'js-yaml';
import request from 'supertest';

// Registers every route, so the spec isn't empty
import '#src/routes/index';
import { getDocHTML, getSpec } from '#src/docs/docs';
import router from '#src/routes/v1/docs';

const app = express();
app.use((_req, res, next) => {
  res.locals.cspNonce = 'test-nonce';
  next();
});
app.use(router);

// As a client receives it, without the undefined values that JSON and YAML leave out
const sentSpec = () => JSON.parse(JSON.stringify(getSpec())) as unknown;

describe('Docs Router', () => {
  describe('GET /', () => {
    it('should return HTML documentation', async () => {
      const response = await request(app).get('/');

      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toContain('text/html');
      expect(response.text).toBe(getDocHTML());
    });

    it('should send a CSP that allows Redoc and has the request nonce for images and media', async () => {
      const response = await request(app).get('/');

      const directives = response.headers['content-security-policy']?.split(';');
      expect(directives).toEqual(
        expect.arrayContaining([
          "img-src 'self' data: 'nonce-test-nonce' https://cdn.redoc.ly",
          "media-src 'self' data: 'nonce-test-nonce'",
          "script-src-elem https://cdn.redoc.ly 'unsafe-inline'"
        ])
      );
    });
  });

  describe('GET /api-spec.yaml', () => {
    it('should return YAML specification', async () => {
      const response = await request(app).get('/api-spec.yaml');

      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toContain('application/yaml');
      expect(load(response.text)).toEqual(sentSpec());
    });
  });

  describe('GET /api-spec.json', () => {
    it('should return JSON specification', async () => {
      const response = await request(app).get('/api-spec.json');

      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toContain('application/json');
      expect(response.body).toEqual(sentSpec());
    });
  });
});
