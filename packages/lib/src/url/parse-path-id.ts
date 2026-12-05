/** Largest value a Postgres `int4` column holds; caps ids, page numbers and the grading points. */
export const PG_INT4_MAX = 2_147_483_647;

/**
 * The id or number in a URL path segment: a whole number from 1 to the
 * largest `int4`, digits only, the same rule the API applies to path ids.
 * Null for anything else.
 */
export function parsePathId(text: string): number | null {
  if (!/^\d+$/.test(text)) return null;
  const id = Number(text);
  return id >= 1 && id <= PG_INT4_MAX ? id : null;
}
