/** The largest page the API accepts (int4); it refuses a larger one with 400. */
const MAX_PAGE = 2_147_483_647;

/** The last page of a list; an empty list still has page 1. */
export function getLastPage(total: number, pageSize: number): number {
  return Math.max(1, Math.ceil(total / pageSize));
}

/** One page of a list, as the API returns it. */
export interface PageOfList {
  readonly page: number;
  readonly pageSize: number;
  readonly total: number;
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

/** The page a URL's `page` asks for; anything but a positive whole number counts as 1. */
export function parsePageNumber(text: string): number {
  return /^[1-9][0-9]*$/.test(text) ? Math.min(Number(text), MAX_PAGE) : 1;
}
