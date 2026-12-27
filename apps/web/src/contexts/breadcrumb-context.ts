import { createContext } from 'react';
import type { Crumb } from '@/lib/breadcrumb';

/** What the breadcrumb and the pages under it share. */
export interface BreadcrumbContextValue {
  /** The last crumbs loaded, so the next page's breadcrumb can start from them while it loads. */
  readonly lastCrumbs: readonly Crumb[];
  readonly setLastCrumbs: (crumbs: readonly Crumb[]) => void;
  /** Whether the page shown is an error or not-found page, which has no breadcrumb. */
  readonly isHidden: boolean;
  readonly setIsHidden: (isHidden: boolean) => void;
}

/** The breadcrumb's state. Pages outside `BreadcrumbProvider` (sign-in) have no breadcrumb. */
export const BreadcrumbContext = createContext<BreadcrumbContextValue>({
  lastCrumbs: [],
  setLastCrumbs: () => {},
  isHidden: false,
  setIsHidden: () => {},
});
