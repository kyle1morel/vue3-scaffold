import { baseLogger, getLogger } from '#src/utils/log';

describe('getLogger', () => {
  it('returns a child logger bound to the module name', () => {
    const result = getLogger('/some/path/test.ts');

    expect(result.bindings()).toEqual({ module: 'test' });
    expect(result.level).toBe(baseLogger.level);
  });
});
