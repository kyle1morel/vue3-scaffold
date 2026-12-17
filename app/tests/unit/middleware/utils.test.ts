import { sanitize, stripNullCharactersFromString } from '#src/middleware/utils';

describe('stripNullCharactersFromString', () => {
  it(String.raw`removes NUL (\\u0000) characters from a string`, () => {
    expect(stripNullCharactersFromString('a\u0000b\u0000c')).toBe('abc');
  });

  it('handles multiple adjacent NULs', () => {
    expect(stripNullCharactersFromString('\u0000\u0000A\u0000B\u0000\u0000')).toBe('AB');
  });
});

describe('sanitize', () => {
  it('recursively sanitizes nested objects and arrays', () => {
    const payload = {
      id: 1,
      name: 'he\u0000llo',
      flags: { a: true, b: false, c: null },
      arr: ['x', 'y\u0000', { z: '1\u0000' }, ['a\u0000', 'b']],
      nested: { deep: { s: 'A\u0000B' } }
    };

    const out = sanitize(payload) as typeof payload;

    expect(out).toEqual({
      id: 1,
      name: 'hello',
      flags: { a: true, b: false, c: null },
      arr: ['x', 'y', { z: '1' }, ['a', 'b']],
      nested: { deep: { s: 'AB' } }
    });
  });

  it('does not alter numbers/booleans/null/undefined primitives', () => {
    expect(sanitize(123)).toBe(123);
    expect(sanitize(true)).toBe(true);
    expect(sanitize(false)).toBe(false);
    expect(sanitize(null as unknown as string)).toBe(null);
    expect(sanitize(undefined as unknown as string)).toBe(undefined);
  });

  it('mutates arrays in place (same reference), but with values sanitized', () => {
    const arr = ['a\u0000', 'b', 'c\u0000'];
    const originalRef = arr;
    const out = sanitize(arr);
    expect(out).toBe(originalRef);
    expect(arr).toEqual(['a', 'b', 'c']);
  });

  it('mutates objects in place (same reference), but with values sanitized', () => {
    const obj = { a: 'a\u0000', b: 'b', nested: { c: 'c\u0000' } };
    const originalRef = obj;
    const out = sanitize(obj);
    expect(out).toBe(originalRef);
    expect(obj).toEqual({ a: 'a', b: 'b', nested: { c: 'c' } });
  });

  it('does not change object keys (only values)', () => {
    const obj: Record<string, string> = { 'ke\u0000y': 'va\u0000l' };
    const out = sanitize(obj) as typeof obj;
    expect(Object.keys(out)).toEqual(['ke\u0000y']);
    expect(out['ke\u0000y']).toBe('val');
  });

  it('leaves non-plain objects effectively unchanged (e.g., Date)', () => {
    const d = new Date('2020-01-01T00:00:00Z');
    const out = sanitize(d);
    expect(out).toBe(d);
    expect((out as Date).toISOString()).toBe('2020-01-01T00:00:00.000Z');
  });
});
