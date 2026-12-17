import compression from 'compression';
import cors from 'cors';
import { randomBytes } from 'crypto';
import express from 'express';
import helmet from 'helmet';
import { STATUS_CODES } from 'node:http';
import { extname, join } from 'path';
import { rateLimit } from 'express-rate-limit';

import { requestSanitizer } from '#src/middleware/requestSanitizer';
import router from '#src/routes/index';
import { Problem } from '#src/utils/index';
import { DEFAULTCORS } from '#src/utils/constants';
import { getLogger, httpLogger } from '#src/utils/log';
import { getSdgLoader, readIdpList } from '#src/utils/utils';
import { state } from './state.ts';

import type { NextFunction, Request, Response } from 'express';
import type { IncomingMessage, ServerResponse } from 'node:http';

const log = getLogger(import.meta.filename);

// Helmet types res as a plain ServerResponse, but Express hands it the full Response.
const cspNonce = (_req: IncomingMessage, res: ServerResponse): string => `'nonce-${(res as Response).locals.cspNonce}'`;

const oidcOrigin = new URL(process.env.FRONTEND_OIDC_AUTHORITY!).origin;
const sdgLoader = getSdgLoader();
const sdgOrigin = new URL(sdgLoader.src).origin;

const appRouter = express.Router();
const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);
// Static files are cheap to serve, and counting them would throttle a few hard refreshes.
app.use(
  ['/api', '/config'],
  rateLimit({
    handler: (req: Request, res: Response): void => {
      new Problem(429, { detail: 'Too many requests, please try again later.' }).send(req, res);
    },
    legacyHeaders: true,
    limit: 250,
    /** @see https://datatracker.ietf.org/doc/html/draft-ietf-httpapi-ratelimit-headers-08 */
    standardHeaders: 'draft-8',
    windowMs: 60000 // 1 minute
  })
);
app.use(compression());
app.use(cors(DEFAULTCORS));
app.use(express.json({ limit: process.env.SERVER_BODYLIMIT }));
app.use(requestSanitizer);
app.set('query parser', 'extended');
app.use((_req, res, next) => {
  res.locals.cspNonce = randomBytes(32).toString('hex');
  next();
});
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        'default-src': ["'self'", oidcOrigin],
        // The SDG loader fetches its signed manifest, then adds the script it names
        'connect-src': ["'self'", oidcOrigin, sdgOrigin],
        'img-src': ["'self'", 'data:'],
        'media-src': ["'self'", 'data:', cspNonce],
        'script-src': ["'self'", cspNonce, sdgOrigin]
      }
    }
  })
);

// Skip if running tests
if (process.env.NODE_ENV !== 'test') {
  app.use(httpLogger);
}

// Block requests until service is ready; probes answer for themselves so a database outage can't fail liveness.
// Shutdown only fails readiness, so requests routed here while draining are still served.
app.use((req: Request, res: Response, next: NextFunction): void => {
  if (req.path === '/api/live' || req.path === '/api/ready') {
    next();
  } else if (!state.ready) {
    new Problem(503, { detail: 'Server is not ready' }).send(req, res);
  } else {
    next();
  }
});

// Disallow all scraping
app.get('/robots.txt', (_req: Request, res: Response): void => {
  res.type('text/plain');
  res.send('User-agent: *\nDisallow: /');
});

// Frontend configuration endpoint
appRouter.get('/config', (_req: Request, res: Response, next: NextFunction): void => {
  try {
    res.status(200).json({
      features: state.features,
      apiPath: process.env.FRONTEND_APIPATH,
      notificationBanner: process.env.FRONTEND_NOTIFICATION_BANNER,
      oidc: {
        authority: process.env.FRONTEND_OIDC_AUTHORITY,
        clientId: process.env.FRONTEND_OIDC_CLIENTID
      },
      gitRev: state.gitRev,
      idpList: readIdpList(),
      sdgLoader
    });
  } catch (err) {
    next(err);
  }
});

// Base API Directory
appRouter.use('/api', router);

// Host the static frontend assets; hashed filenames change whenever content does, so browsers can keep them forever.
appRouter.use('/assets', express.static(join(import.meta.dirname, './dist/assets'), { immutable: true, maxAge: '1y' }));
// index.html is left to the fallback below so it always gets no-cache.
appRouter.use('/', express.static(join(import.meta.dirname, './dist'), { index: false }));

// SPA history fallback: client routes get index.html, while unknown API paths and missing files stay 404.
// index.html must always revalidate, as it points at the current build's hashed assets.
appRouter.get('/{*splat}', (req: Request, res: Response, next: NextFunction): void => {
  if (req.path.startsWith('/api') || extname(req.path)) return next();
  res.set('Cache-Control', 'no-cache');
  res.sendFile(join(import.meta.dirname, './dist/index.html'));
});

// Root level Router
app.use('/', appRouter);

// Handle 404
app.use((req: Request, res: Response): void => {
  new Problem(404).send(req, res);
});

/**
 * Handles errors that occur during the request-response lifecycle.
 * Logs the error stack if available and sends an appropriate response
 * to the client based on the type of error.
 * @param err - The error object that was thrown.
 * @param req - The HTTP request object.
 * @param res - The HTTP response object.
 * @param _next - The next middleware function in the stack (unused).
 */
export function errorHandler(
  err: Error,
  req: Request,
  res: Response,
  _next: NextFunction // eslint-disable-line @typescript-eslint/no-unused-vars
): void {
  if (err instanceof Problem) {
    // httpLogger already logs every failed response; only 5xx needs the detail and stack logged here.
    if (err.status >= 500) log.error(err);
    err.send(req, res);
  } else {
    // Express's body and file errors carry a status. Their messages are never sent, since errors from other
    // code can hold database or internal detail; the client gets only the standard text for the status.
    const { status } = err as Error & { status?: unknown };
    const code = typeof status === 'number' && status >= 400 && status < 600 && STATUS_CODES[status] ? status : 500;

    if (code >= 500) log.error(err);
    new Problem(code).send(req, res);
  }
}

// Handle 500
app.use(errorHandler);

export default app;
