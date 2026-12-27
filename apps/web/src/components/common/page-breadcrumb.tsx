'use client';

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@repo/ui/breadcrumb';
import { Skeleton } from '@repo/ui/skeleton';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Fragment, Suspense, use, useEffect } from 'react';
import { useBreadcrumb } from '@/hooks/use-breadcrumb';
import { getKnownCrumbs, type Crumb } from '@/lib/breadcrumb';

/** Crumbs still loading, from the server; null = the page did not load, so it has no breadcrumb. */
type LoadingCrumbs = Promise<readonly Crumb[] | null>;

/**
 * The breadcrumb of any page, for its route in `@breadcrumb`. While `items`
 * loads, the crumbs it shares with the previous page stay on screen.
 */
export function PageBreadcrumb({
  items,
  parentCount,
}: {
  /** From the outermost page in; the last one is the page itself. */
  items: LoadingCrumbs;
  /** How many crumbs come before the page's own. */
  parentCount: number;
}) {
  return (
    // The outer boundary is for the prerendered shell, where the path is not known.
    <Suspense fallback={<CrumbList crumbs={[]} isComplete={false} />}>
      <Suspense fallback={<KnownCrumbs parentCount={parentCount} />}>
        <LoadedCrumbs items={items} />
      </Suspense>
    </Suspense>
  );
}

/** The crumbs known from the previous page. */
function KnownCrumbs({ parentCount }: { parentCount: number }) {
  const pathname = usePathname();
  const { lastCrumbs } = useBreadcrumb();
  return <CrumbList {...getKnownCrumbs(lastCrumbs, pathname, parentCount)} />;
}

/** The page's own crumbs, remembered for the next page. */
function LoadedCrumbs({ items }: { items: LoadingCrumbs }) {
  const crumbs = use(items);
  const { setLastCrumbs } = useBreadcrumb();

  useEffect(() => {
    if (crumbs) setLastCrumbs(crumbs);
  }, [crumbs, setLastCrumbs]);

  return crumbs && <CrumbList crumbs={crumbs} isComplete />;
}

/** The trail above a page's content, lined up with the page's `main`. */
function CrumbList({
  crumbs,
  isComplete,
}: {
  crumbs: readonly Crumb[];
  /** Whether the last crumb is the current page; if not, a placeholder stands for it. */
  isComplete: boolean;
}) {
  return (
    <Breadcrumb className="mx-auto w-full max-w-350 px-4 pt-3 md:px-6 md:pt-5">
      <BreadcrumbList className="gap-y-0.5">
        {crumbs.map(({ label, href }, i) => (
          <Fragment key={href}>
            {i > 0 && <BreadcrumbSeparator />}
            <BreadcrumbItem className="min-w-0">
              {isComplete && i === crumbs.length - 1 ? (
                <BreadcrumbPage className="text-muted-foreground wrap-anywhere">
                  {label}
                </BreadcrumbPage>
              ) : (
                <BreadcrumbLink
                  render={<Link href={href} />}
                  className="text-primary hover:text-primary focus-visible:ring-ring/50 -mx-1 -my-3 inline-flex min-h-11 items-center rounded-md px-1 wrap-anywhere focus-visible:ring-3 focus-visible:outline-none"
                >
                  {label}
                </BreadcrumbLink>
              )}
            </BreadcrumbItem>
          </Fragment>
        ))}
        {!isComplete && (
          <>
            {crumbs.length > 0 && <BreadcrumbSeparator />}
            <BreadcrumbItem className="min-h-5">
              <Skeleton
                role="status"
                aria-label="Loading"
                className="bg-border h-3 w-28 motion-reduce:animate-none"
              />
            </BreadcrumbItem>
          </>
        )}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
