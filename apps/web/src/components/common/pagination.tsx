'use client';

import { cn } from '@repo/ui/lib/utils';
import { ChevronLeftIcon, ChevronRightIcon } from 'lucide-react';

const STEP_BUTTON_CLASS =
  'text-muted-foreground hover:text-foreground focus-visible:ring-ring/50 aria-disabled:hover:text-[#8b94a5] flex min-h-11 min-w-11 cursor-pointer items-center justify-center gap-1.5 rounded-lg px-2.5 text-sm font-semibold focus-visible:ring-3 focus-visible:outline-none aria-disabled:cursor-default aria-disabled:text-[#8b94a5]';

/**
 * Numbered pages of any paged list, with Previous and Next; below `md` those
 * two are icons only. Renders nothing when there is one page. The current
 * page and an unavailable step do nothing. They stay focusable
 * (`aria-disabled`, not `disabled`), so the keyboard focus stays on the
 * button that reached the first or last page.
 */
export function Pagination({
  page,
  lastPage,
  onPageChange,
  label = 'Pages',
}: {
  /** The page shown now, from 1. */
  page: number;
  lastPage: number;
  /** Called with another existing page only. */
  onPageChange: (page: number) => void;
  /** The nav's accessible name; name the list when a page has two ("Classmates pages"). */
  label?: string;
}) {
  if (lastPage <= 1) return null;
  const pages = Array.from({ length: lastPage }, (_, index) => index + 1);
  const goTo = (target: number): void => {
    if (target !== page && target >= 1 && target <= lastPage) {
      onPageChange(target);
    }
  };

  return (
    <nav aria-label={label}>
      <ul className="flex flex-wrap items-center justify-center">
        <li>
          <button
            type="button"
            aria-label="Previous page"
            aria-disabled={page <= 1}
            onClick={() => goTo(page - 1)}
            className={STEP_BUTTON_CLASS}
          >
            <ChevronLeftIcon aria-hidden className="size-4" />
            <span className="max-md:hidden">Previous</span>
          </button>
        </li>
        {pages.map((number) => (
          <li key={number}>
            <button
              type="button"
              aria-label={`Page ${number}`}
              aria-current={number === page ? 'page' : undefined}
              onClick={() => goTo(number)}
              className="group focus-visible:ring-ring/50 flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg focus-visible:ring-3 focus-visible:outline-none aria-[current=page]:cursor-default"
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
            </button>
          </li>
        ))}
        <li>
          <button
            type="button"
            aria-label="Next page"
            aria-disabled={page >= lastPage}
            onClick={() => goTo(page + 1)}
            className={STEP_BUTTON_CLASS}
          >
            <span className="max-md:hidden">Next</span>
            <ChevronRightIcon aria-hidden className="size-4" />
          </button>
        </li>
      </ul>
    </nav>
  );
}
