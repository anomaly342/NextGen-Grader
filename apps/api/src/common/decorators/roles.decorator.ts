import type { Role } from '@repo/prisma';
import { Reflector } from '@nestjs/core';

/**
 * The Roles allowed on a controller or handler, e.g. `@Roles([Role.TEACHER])`.
 * A handler's `@Roles` replaces its controller's. Enforced by RolesGuard, which
 * also answers 401 NOT_SIGNED_IN without a session, so no SessionGuard is needed.
 */
export const Roles = Reflector.createDecorator<Role[]>();
