/**
 * Builds the `like` or `ilike` pattern for values that contain some text. Escapes the characters that the pattern would
 * otherwise treat as special, so a search for `_` or `%` finds only that character.
 * @param text - The text to look for.
 * @returns The pattern.
 */
export const containsPattern = (text: string): string => `%${text.replace(/[\\%_]/g, String.raw`\$&`)}%`;
