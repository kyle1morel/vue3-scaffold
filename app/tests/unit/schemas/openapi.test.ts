import '#src/routes/index';
import { getSpec } from '#src/docs/docs';
import { schema as userSchema } from '#src/schemas/request/user';

import type { OperationObject } from 'openapi3-ts/oas30';

// Importing '#src/routes/index' above pulls in every v1 route file, so every openapiRoute() call
// has run and registered its schemas before getSpec() builds the document below.
describe('getSpec', () => {
  // Generated frontend types key operations by id, so a collision would silently merge two endpoints.
  it('gives every operation a unique operationId', () => {
    const operationIds = Object.values(getSpec().paths ?? {}).flatMap((pathItem) =>
      Object.values(pathItem as Record<string, OperationObject>).map((operation) => operation.operationId)
    );

    expect(operationIds.every(Boolean)).toBe(true);
    expect(new Set(operationIds).size).toBe(operationIds.length);
  });
});

describe('.strict() schemas reject unknown keys', () => {
  it('rejects an extra field on a strict request schema', () => {
    const valid = { sub: 'user' };

    expect(userSchema.searchUsers.body.safeParse(valid).success).toBe(true);
    expect(userSchema.searchUsers.body.safeParse({ ...valid, extraField: 'nope' }).success).toBe(false);
  });
});
