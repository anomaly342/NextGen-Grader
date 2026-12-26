import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@repo/ui/breadcrumb';
import Link from 'next/link';
import { Fragment } from 'react';

/** The trail above a page's content, from the outermost page in. */
export function PageBreadcrumb({
  items,
}: {
  /** Without `href`, the item is the current page and not a link. */
  items: readonly { readonly label: string; readonly href?: string }[];
}) {
  return (
    <Breadcrumb className="px-1">
      <BreadcrumbList className="gap-y-0.5">
        {items.map(({ label, href }, i) => (
          <Fragment key={href ?? label}>
            {i > 0 && <BreadcrumbSeparator />}
            <BreadcrumbItem className="min-w-0">
              {href ? (
                <BreadcrumbLink
                  render={<Link href={href} />}
                  className="text-primary hover:text-primary focus-visible:ring-ring/50 -mx-1 -my-3 inline-flex min-h-11 items-center rounded-md px-1 wrap-anywhere focus-visible:ring-3 focus-visible:outline-none"
                >
                  {label}
                </BreadcrumbLink>
              ) : (
                <BreadcrumbPage className="text-muted-foreground wrap-anywhere">
                  {label}
                </BreadcrumbPage>
              )}
            </BreadcrumbItem>
          </Fragment>
        ))}
      </BreadcrumbList>
    </Breadcrumb>
  );
}
