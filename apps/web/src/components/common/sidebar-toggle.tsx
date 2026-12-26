'use client';

import { SidebarTrigger, useSidebar } from '@repo/ui/sidebar';

/** The top bar's button, from `md` up, that collapses the sidebar to icons and expands it again. */
export function SidebarToggle() {
  const { open } = useSidebar();
  const label = open ? 'Collapse sidebar' : 'Expand sidebar';

  return (
    <SidebarTrigger
      aria-label={label}
      aria-expanded={open}
      aria-controls="main-nav"
      title={label}
      className="text-muted-foreground aria-expanded:text-muted-foreground -ml-2.5 hidden size-11 rounded-lg aria-expanded:not-hover:bg-transparent md:inline-flex [&_svg]:size-5!"
    />
  );
}
