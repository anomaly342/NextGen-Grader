/** The LIKE pattern for text that contains `searchInput`. `%`, `_` and `\` are LIKE syntax; escaped, they match themselves. */
export function buildLikePattern(searchInput: string): string {
  return `%${searchInput.replace(/[\\%_]/g, '\\$&')}%`;
}
