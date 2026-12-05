import { PG_INT4_MAX } from './parse-path-id.ts';

/** One page of a list, as the API returns it. */
export interface PageOfList {
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
}

/** The last page of a list; an empty list still has page 1. */
export function getLastPage(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

/** The last page, when `page` is past the end of the list; null when it exists. */
export function getPageToMoveTo({
  page,
  pageSize,
  total,
}: PageOfList): number | null {
  const lastPage = getLastPage(total, pageSize);
  return page > lastPage ? lastPage : null;
}

/** The 1-based item range shown on `page` (`{ start: 0, end: 0 }` when the list is empty). */
export function getPageRange({ page, pageSize, total }: PageOfList): {
  readonly start: number;
  readonly end: number;
} {
  if (total <= 0) return { start: 0, end: 0 };
  const start = (page - 1) * pageSize + 1;
  return { start, end: Math.min(page * pageSize, total) };
}

/** `basePath` for page 1, or `basePath?page=<page>` for later pages. */
export function getPageHref(basePath: string, page: number): string {
  return page <= 1 ? basePath : `${basePath}?page=${page}`;
}

/**
 * The page a URL's `page` query parameter asks for; anything but a positive
 * whole number counts as 1. When a query string repeats `page`, the first
 * value wins (matching `URLSearchParams.get`).
 */
export function parsePageNumber(
  value: string | readonly string[] | undefined,
): number {
  const text = typeof value === 'string' ? value : (value?.[0] ?? '');
  // The API refuses a page above the largest int4 with 400, so cap it there.
  return /^[1-9][0-9]*$/.test(text) ? Math.min(Number(text), PG_INT4_MAX) : 1;
}
