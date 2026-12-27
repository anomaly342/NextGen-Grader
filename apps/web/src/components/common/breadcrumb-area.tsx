'use client';

import type { ReactNode } from 'react';
import { useBreadcrumb } from '@/hooks/use-breadcrumb';

/** Where the main layout shows the current page's breadcrumb; hidden while the page shows `HideBreadcrumb`. */
export function BreadcrumbArea({ children }: { children: ReactNode }) {
  const { isHidden } = useBreadcrumb();
  return <div hidden={isHidden}>{children}</div>;
}
