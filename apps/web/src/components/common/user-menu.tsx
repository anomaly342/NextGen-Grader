'use client';

import type { ModelRow } from '@repo/prisma';
import { Button } from '@repo/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@repo/ui/dropdown-menu';
import { LogOutIcon, UserRoundIcon } from 'lucide-react';
import Link from 'next/link';
import { UserAvatar } from '@/components/common/user-avatar';
import { useLogout } from '@/hooks/use-logout';

/** The header's account menu: who is signed in, a link to `/account`, and Log out. */
export function UserMenu({
  user,
}: {
  user: Pick<ModelRow<'User'>, 'name' | 'email' | 'avatarUrl'>;
}) {
  const { logout, isBusy: isLoggingOut } = useLogout();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            variant="ghost"
            aria-label={`Account menu, ${user.name}`}
            className="size-11 rounded-full p-0"
          />
        }
      >
        <UserAvatar user={user} className="size-8.5 text-xs" />
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        sideOffset={6}
        className="w-70 max-w-[calc(100vw-24px)] rounded-[12px] p-1.5 shadow-[0_2px_6px_#161d2b0f,0_16px_40px_#161d2b24] ring-0"
      >
        <DropdownMenuGroup>
          <DropdownMenuLabel className="text-foreground flex flex-col gap-0.5 px-3 pt-2.5 pb-3">
            <strong className="text-[15px] leading-5 font-semibold">
              {user.name}
            </strong>
            <span className="text-muted-foreground text-[13px] leading-4.5 font-normal wrap-anywhere">
              {user.email}
            </span>
          </DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator className="mx-1.5 mt-0 mb-1.5" />
        <DropdownMenuItem
          render={<Link href="/account" />}
          className="min-h-11 gap-2.5 rounded-lg px-3 text-[15px] font-semibold"
        >
          <UserRoundIcon strokeWidth={1.6} className="text-muted-foreground" />
          Account
        </DropdownMenuItem>
        <DropdownMenuItem
          disabled={isLoggingOut}
          onClick={logout}
          className="min-h-11 gap-2.5 rounded-lg px-3 text-[15px] font-semibold"
        >
          <LogOutIcon strokeWidth={1.6} className="text-muted-foreground" />
          Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
