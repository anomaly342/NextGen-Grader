import { getInitials } from '@repo/lib/user/initials';
import type { ModelRow } from '@repo/prisma';
import { Avatar, AvatarFallback, AvatarImage } from '@repo/ui/avatar';
import { cn } from '@repo/ui/lib/utils';

/** A User's photo, or their initials when there is no photo or it fails to load. Decorative; put the name beside it. */
export function UserAvatar({
  user,
  className,
}: {
  user: Pick<ModelRow<'User'>, 'name' | 'avatarUrl'>;
  /** Sets the avatar's size and, through the font size, the size of the initials. */
  className?: string;
}) {
  return (
    <Avatar aria-hidden className={cn('after:border-0', className)}>
      <AvatarImage src={user.avatarUrl} alt="" referrerPolicy="no-referrer" />
      <AvatarFallback className="bg-primary/10 text-primary text-[length:inherit] font-extrabold">
        {getInitials(user.name)}
      </AvatarFallback>
    </Avatar>
  );
}
