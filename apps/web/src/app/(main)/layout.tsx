import { Role } from '@repo/prisma/enums';
import { SidebarProvider } from '@repo/ui/sidebar';
import { TooltipProvider } from '@repo/ui/tooltip';
import { Suspense, type ReactNode } from 'react';
import { AppHeader } from '@/components/common/app-header';
import { AppSidebar } from '@/components/common/app-sidebar';
import { SidebarNavItem } from '@/components/common/sidebar-nav-item';
import { UserMenu } from '@/components/common/user-menu';
import { requireCurrentUser } from '@/lib/current-user';

/** Layout for every page behind sign-in: the sidebar, and the top bar with the user menu. */
export default function MainLayout({ children }: { children: ReactNode }) {
  return (
    <TooltipProvider>
      <SidebarProvider className="flex-1 [--sidebar-width-icon:--spacing(16)]! [--sidebar-width:--spacing(62)]!">
        <AppSidebar>
          <Suspense>
            <CurrentUserNav />
          </Suspense>
        </AppSidebar>
        <div className="flex min-w-0 flex-1 flex-col">
          <AppHeader>
            <Suspense fallback={<span aria-hidden className="size-11" />}>
              <CurrentUserMenu />
            </Suspense>
          </AppHeader>
          {children}
        </div>
      </SidebarProvider>
    </TooltipProvider>
  );
}

/** The page links for the signed-in User's Role. A Teacher has no pages here yet. */
async function CurrentUserNav() {
  const user = await requireCurrentUser();
  return user.role === Role.STUDENT && <SidebarNavItem page="classrooms" />;
}

/** The user menu for the signed-in User. The proxy already sent everyone else to `/login`. */
async function CurrentUserMenu() {
  const { name, email, avatarUrl } = await requireCurrentUser();
  return <UserMenu user={{ name, email, avatarUrl }} />;
}
