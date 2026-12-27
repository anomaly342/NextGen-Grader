import { useContext } from 'react';
import {
  BreadcrumbContext,
  type BreadcrumbContextValue,
} from '@/contexts/breadcrumb-context';

/** The breadcrumb's shared state: the last crumbs loaded, and whether it is hidden. */
export function useBreadcrumb(): BreadcrumbContextValue {
  return useContext(BreadcrumbContext);
}
