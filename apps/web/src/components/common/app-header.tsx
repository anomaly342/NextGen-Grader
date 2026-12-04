import Link from 'next/link';
import type { ReactNode } from 'react';
import { Logo } from '@/components/common/logo';
import { SidebarToggle } from '@/components/common/sidebar-toggle';

/** The top bar of every signed-in page: the sidebar toggle (below `md`, the logo home link), then `children` on the right. */
export function AppHeader({ children }: { children?: ReactNode }) {
  return (
    <header className="bg-card sticky top-0 z-20 flex h-16 items-center justify-between gap-4 border-b px-4">
      <SidebarToggle />
      <Link
        href="/"
        className="focus-visible:ring-ring/50 flex min-h-11 items-center gap-2.5 rounded-lg text-base font-extrabold tracking-[-0.01em] focus-visible:ring-3 focus-visible:outline-none md:hidden"
      >
        <Logo className="size-7 rounded-[7px] stroke-3 p-1.75" />
        NextGen Grader
      </Link>
      {children}
    </header>
  );
}
