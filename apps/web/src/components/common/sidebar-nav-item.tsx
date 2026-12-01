'use client';

import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from '@repo/ui/sidebar';
import { SchoolIcon, UserRoundIcon } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';

const PAGES = {
  classrooms: { href: '/classrooms', label: 'Classrooms', Icon: SchoolIcon },
  account: { href: '/account', label: 'Account', Icon: UserRoundIcon },
} as const;

/** A sidebar link, marked as current on its page and every page under it. */
export function SidebarNavItem({ page }: { page: keyof typeof PAGES }) {
  const pathname = usePathname();
  const { href, label, Icon } = PAGES[page];
  const isCurrent = isUnderPath(pathname, href);

  return (
    <SidebarMenu>
      <SidebarMenuItem>
        <SidebarMenuButton
          isActive={isCurrent}
          tooltip={label}
          render={
            <Link href={href} aria-current={isCurrent ? 'page' : undefined} />
          }
          className="[&_svg]:text-muted-foreground data-active:[&_svg]:text-sidebar-accent-foreground not-data-active:hover:bg-accent not-data-active:hover:text-foreground h-auto min-h-9.5 gap-3 rounded-lg px-3 py-0 text-[15px] group-data-[collapsible=icon]:h-9.5! group-data-[collapsible=icon]:w-full! group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:p-0! data-active:font-semibold [&_svg]:size-4.5"
        >
          <Icon aria-hidden strokeWidth={isCurrent ? 2.2 : 2} />
          <span className="group-data-[collapsible=icon]:sr-only">{label}</span>
        </SidebarMenuButton>
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

/** Whether `pathname` is `path` or below it, by whole segments: `/classrooms-old` is not under `/classrooms`. */
function isUnderPath(pathname: string, path: string): boolean {
  return pathname === path || pathname.startsWith(`${path}/`);
}
