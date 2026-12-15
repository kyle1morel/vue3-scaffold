import { containsPattern } from '#src/db/utils/containsPattern';

describe('containsPattern', () => {
  it.each([
    ['plain text', 'vic', '%vic%'],
    ['an underscore', 'jane_doe', String.raw`%jane\_doe%`],
    ['a percent sign', '100%', String.raw`%100\%%`],
    ['a backslash', String.raw`a\b`, String.raw`%a\\b%`],
    ['every special character, each time it appears', String.raw`_%\_`, String.raw`%\_\%\\\_%`],
    ['an empty string', '', '%%']
  ])('handles %s', (_, text, pattern) => {
    expect(containsPattern(text)).toBe(pattern);
  });
});
