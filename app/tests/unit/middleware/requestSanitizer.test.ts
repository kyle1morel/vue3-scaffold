import express from 'express';
import request from 'supertest';

import { requestSanitizer } from '#src/middleware/requestSanitizer';

import type { Request, Response } from 'express';

function buildApp() {
  const app = express();
  app.use(express.json());
  app.use(requestSanitizer);
  app.post('/echo', (req: Request, res: Response) => {
    res.status(200).json(req.body);
  });
  app.get('/ping', (_req, res) => {
    res.status(200).json({ ok: true });
  });
  return app;
}

describe('requestSanitizer middleware', () => {
  it('recursively strips NULs inside nested objects/arrays', async () => {
    const payload = {
      id: 123,
      meta: {
        note: 'he\u0000llo',
        tags: ['x', 'y\u0000', 'z'],
        nested: [{ a: '1\u0000' }, { b: '2' }]
      },
      flags: { active: true, count: 0, nullable: null }
    };

    const res = await request(buildApp()).post('/echo').send(payload);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: 123,
      meta: {
        note: 'hello',
        tags: ['x', 'y', 'z'],
        nested: [{ a: '1' }, { b: '2' }]
      },
      flags: { active: true, count: 0, nullable: null }
    });
  });

  it('GET with no body is a no-op (does not throw)', async () => {
    const res = await request(buildApp()).get('/ping');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
  });
});
