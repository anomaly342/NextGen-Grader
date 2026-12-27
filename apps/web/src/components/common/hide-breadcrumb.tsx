'use client';

import { useLayoutEffect } from 'react';
import { useBreadcrumb } from '@/hooks/use-breadcrumb';

/** Hides the main layout's breadcrumb while it is on the page. For error and not-found pages. */
export function HideBreadcrumb() {
  const { setIsHidden } = useBreadcrumb();
  useLayoutEffect(() => {
    setIsHidden(true);
    return () => setIsHidden(false);
  }, [setIsHidden]);
  return null;
}
