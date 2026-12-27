/** One step of a breadcrumb: a page and its path. */
export interface Crumb {
  readonly label: string;
  readonly href: string;
}

/**
 * What the breadcrumb of the page at `pathname` can show before its own
 * crumbs load, from `lastCrumbs`, the previous page's. `isComplete` = the page
 * was already one of them (the User went back up), so nothing is missing;
 * otherwise only its parents, the first `parentCount`, are known.
 */
export function getKnownCrumbs(
  lastCrumbs: readonly Crumb[],
  pathname: string,
  parentCount: number,
): { readonly crumbs: readonly Crumb[]; readonly isComplete: boolean } {
  const isComplete = lastCrumbs
    .slice(parentCount)
    .some(({ href }) => href === pathname);
  const count = isComplete ? parentCount + 1 : parentCount;
  return { crumbs: lastCrumbs.slice(0, count), isComplete };
}
