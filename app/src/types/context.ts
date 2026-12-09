import { AsyncLocalStorage } from 'node:async_hooks';

import type { TokenPayload } from './auth.ts';
import type { AuthType } from '#src/utils/enums';

export const requestContext = new AsyncLocalStorage<{ principal: string }>();

export interface LocalContext {
  currentContext: CurrentContext;
}

export interface CurrentContext {
  authType: AuthType;
  bearerToken?: string;
  tokenPayload?: TokenPayload;
  userId?: string;
}
