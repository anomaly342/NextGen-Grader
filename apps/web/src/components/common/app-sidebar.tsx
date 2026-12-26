import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarHeader,
  SidebarSeparator,
} from '@repo/ui/sidebar';
import Link from 'next/link';
import { Suspense, type ReactNode } from 'react';
import { Logo } from '@/components/common/logo';
import { SidebarNavItem } from '@/components/common/sidebar-nav-item';

/** The sidebar beside every signed-in page from `md` up: the logo home link, `children` (the page links), then Account. */
export function AppSidebar({ children }: { children: ReactNode }) {
  return (
    <Sidebar id="main-nav" collapsible="icon">
      <nav aria-label="Main" className="flex min-h-0 flex-1 flex-col">
        <SidebarHeader className="h-16 shrink-0 justify-center border-b px-5 py-0 group-data-[collapsible=icon]:items-center group-data-[collapsible=icon]:px-0">
          <Link
            href="/"
            aria-label="NextGen Grader home"
            className="focus-visible:ring-ring/50 flex min-h-11 items-center gap-2.5 rounded-lg group-data-[collapsible=icon]:w-11 group-data-[collapsible=icon]:justify-center focus-visible:ring-3 focus-visible:outline-none"
          >
            <Logo className="stroke-3 p-2" />
            <span className="flex flex-col whitespace-nowrap group-data-[collapsible=icon]:hidden">
              <span className="text-base leading-[1.15] font-bold tracking-[-0.01em]">
                NextGen Grader
              </span>
              <span className="text-muted-foreground text-xs leading-[1.15]">
                KMUTNB
              </span>
            </span>
          </Link>
        </SidebarHeader>
        <SidebarContent className="px-3 pt-5">{children}</SidebarContent>
        <SidebarFooter className="gap-3 px-3 pt-4 pb-4">
          <SidebarSeparator className="mx-0" />
          <Suspense>
            <SidebarNavItem page="account" />
          </Suspense>
        </SidebarFooter>
      </nav>
    </Sidebar>
  );
}
