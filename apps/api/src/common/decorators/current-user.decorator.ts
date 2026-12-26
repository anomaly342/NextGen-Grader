import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { SessionRequest, SessionUser } from '@/sessions/interfaces';

/** The signed-in User. Use only on routes behind `@UseGuards(SessionGuard)` or `@Roles`. */
export const CurrentUser = createParamDecorator(function readSessionUser(
  _data: unknown,
  context: ExecutionContext,
): SessionUser {
  const { session } = context.switchToHttp().getRequest<SessionRequest>();
  return {
    id: session!.id,
    email: session!.email,
    name: session!.name,
    avatarUrl: session!.avatarUrl,
    role: session!.role,
  };
});
