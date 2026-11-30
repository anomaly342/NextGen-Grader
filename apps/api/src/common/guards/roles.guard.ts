import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import { AUTH_ERROR_CODE } from '@repo/lib/auth/error-codes';
import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Roles } from '@/common/decorators/roles.decorator';
import type { SessionRequest } from '@/sessions/interfaces/session-request.interface';

/**
 * Enforces `@Roles` on a route handler. Only the handler is read: `@Roles` on
 * a controller is refused by lint, so every route states its own access. A
 * route without `@Roles` is not role-checked. Always throws instead of returning false, so every
 * refusal carries a `code` rather than Nest's default 403 body.
 */
@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  /** Throws 401 NOT_SIGNED_IN with no User session, 403 FORBIDDEN for a Role not listed. */
  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') return true;
    const roles = this.reflector.get(Roles, context.getHandler());
    if (!roles) return true;
    const { session } = context.switchToHttp().getRequest<SessionRequest>();
    if (!session) {
      throw new UnauthorizedException({
        code: AUTH_ERROR_CODE.NOT_SIGNED_IN,
        message: 'Sign in first',
      });
    }
    // `@Roles()` with no list stores `{}`: it allows nobody.
    if (Array.isArray(roles) && roles.includes(session.role)) return true;
    throw new ForbiddenException({
      code: API_ERROR_CODE.FORBIDDEN,
      message: 'Your Role may not do this',
    });
  }
}
