'use client';

import { getPageHref } from '@repo/lib/url/page-number';
import { cn } from '@repo/ui/lib/utils';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

const STEP_BUTTON_CLASS =
  'text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 aria-disabled:hover:text-[#8b94a5] flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold focus-visible:ring-3 focus-visible:outline-none aria-disabled:cursor-default aria-disabled:text-[#8b94a5]';

const PAGE_BUTTON_CLASS =
  'group focus-visible:ring-ring/50 flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg focus-visible:ring-3 focus-visible:outline-none aria-[current=page]:cursor-default';

/** How a `Pagination` control navigates: via a client callback or a `<Link>` URL. */
type PaginationNavigation =
  | { readonly kind: 'callback'; readonly onNavigate: (target: number) => void }
  | { readonly kind: 'link'; readonly basePath: string; readonly page: number };

/**
 * Numbered pages of any paged list, with Previous and Next; below `md` those
 * two are icons only. Renders nothing when there is one page. Pass
 * `onPageChange` for button-driven client lists or `basePath` for `<Link>`
 * navigation on server-rendered pages. The current page and an unavailable
 * step do nothing, and stay focusable (`aria-disabled`, not `disabled`), so
 * keyboard users can inspect them and focus stays put at the ends.
 */
export function Pagination({
  page,
  lastPage,
  onPageChange,
  basePath,
  label = 'Pages',
}: {
  /** The page shown now, from 1. */
  page: number;
  lastPage: number;
  /** The nav's accessible name; name the list when a page has two ("Classmates pages"). */
  label?: string;
} & (
  | {
      /** Called with another existing page only. */
      onPageChange: (page: number) => void;
      basePath?: never;
    }
  | {
      /** Base path for `<Link>` navigation (`basePath` for page 1, `basePath?page=N` for later pages). */
      basePath: string;
      onPageChange?: never;
    }
)) {
  if (lastPage <= 1) return null;
  const pages = Array.from({ length: lastPage }, (_, index) => index + 1);
  const navigation: PaginationNavigation =
    basePath !== undefined
      ? { kind: 'link', basePath, page }
      : {
          kind: 'callback',
          onNavigate: (target: number): void => {
            if (target !== page && target >= 1 && target <= lastPage) {
              onPageChange(target);
            }
          },
        };

  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap items-center justify-center">
        <li>
          <PageControl
            target={page - 1}
            isDisabled={page <= 1}
            isCurrent={false}
            ariaLabel="Previous page"
            className={STEP_BUTTON_CLASS}
            navigation={navigation}
          >
            <ChevronLeftIcon aria-hidden className="size-4" />
            <span className="max-md:hidden">Previous</span>
          </PageControl>
        </li>
        {pages.map((number) => (
          <li key={number}>
            <PageControl
              target={number}
              isDisabled={false}
              isCurrent={number === page}
              ariaLabel={`Page ${number}`}
              className={PAGE_BUTTON_CLASS}
              navigation={navigation}
            >
              <span
                className={cn(
                  'flex h-8 min-w-8 items-center justify-center rounded-lg px-1.5 text-sm',
                  number === page
                    ? 'bg-sidebar-accent text-primary font-extrabold'
                    : 'text-muted-foreground group-hover:bg-accent font-semibold',
                )}
              >
                {number}
              </span>
            </PageControl>
          </li>
        ))}
        <li>
          <PageControl
            target={page + 1}
            isDisabled={page >= lastPage}
            isCurrent={false}
            ariaLabel="Next page"
            className={STEP_BUTTON_CLASS}
            navigation={navigation}
          >
            <span className="max-md:hidden">Next</span>
            <ChevronRightIcon aria-hidden className="size-4" />
          </PageControl>
        </li>
      </ul>
    </nav>
  );
}

/** One pagination step or page number, rendered as a button or a link. */
function PageControl({
  target,
  isDisabled,
  isCurrent,
  ariaLabel,
  className,
  navigation,
  children,
}: {
  target: number;
  isDisabled: boolean;
  isCurrent: boolean;
  ariaLabel: string;
  className: string;
  navigation: PaginationNavigation;
  children: ReactNode;
}) {
  if (navigation.kind === 'callback') {
    return (
      <button
        type="button"
        aria-label={ariaLabel}
        aria-current={isCurrent ? 'page' : undefined}
        aria-disabled={isDisabled || undefined}
        onClick={() => navigation.onNavigate(target)}
        className={className}
      >
        {children}
      </button>
    );
  }
  const isInert = isDisabled || isCurrent;
  // Keep rendering `<Link>` even when disabled/current so React reconciles the
  // same element and keyboard focus stays on Previous/Next when reaching an end.
  return (
    <Link
      href={getPageHref(
        navigation.basePath,
        isInert ? navigation.page : target,
      )}
      prefetch={isInert ? false : undefined}
      aria-label={ariaLabel}
      aria-current={isCurrent ? 'page' : undefined}
      aria-disabled={isDisabled || undefined}
      onClick={isInert ? (event) => event.preventDefault() : undefined}
      className={className}
    >
      {children}
    </Link>
  );
}
