'use client';

import { useMemo, useState, type ReactNode } from 'react';
import { BreadcrumbContext } from '@/contexts/breadcrumb-context';
import type { Crumb } from '@/lib/breadcrumb';

/** Keeps the breadcrumb's state while the User moves between pages. */
export function BreadcrumbProvider({ children }: { children: ReactNode }) {
  const [lastCrumbs, setLastCrumbs] = useState<readonly Crumb[]>([]);
  const [isHidden, setIsHidden] = useState(false);
  const value = useMemo(
    () => ({ lastCrumbs, setLastCrumbs, isHidden, setIsHidden }),
    [lastCrumbs, isHidden],
  );
  return <BreadcrumbContext value={value}>{children}</BreadcrumbContext>;
}
