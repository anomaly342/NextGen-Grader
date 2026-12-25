import type { ModelRow } from '@repo/prisma';
import { Role } from '@repo/prisma/enums';
import { HOME_PATH, LOGIN_PATH, SETUP_PATH, withNext } from './next-path.ts';
import { isUnderPath } from '../url/is-under-path.ts';

/** My Classrooms; it and every page under it are the Student's. */
const CLASSROOMS_PATH = '/classrooms';
/** The account page. */
const ACCOUNT_PATH = '/account';

/** What the proxy knows about the signed-in User (from `GET /auth/me`). */
type SignedInUser = Pick<ModelRow<'User'>, 'role' | 'credentialsSetAt'>;

/** One page navigation, as the proxy sees it. */
interface Navigation {
  pathname: string;
  /** The query string with its leading `?`, or `''`. */
  search: string;
  /** null when there is no cookie or the session is not current. */
  user: SignedInUser | null;
}

/** Where the proxy sends this navigation, or null to let it through. */
export function getAuthRedirect({
  pathname,
  search,
  user,
}: Navigation): string | null {
  const here = `${pathname}${search}`;
  if (!user) {
    return pathname === LOGIN_PATH ? null : withNext(LOGIN_PATH, here);
  }
  if (user.credentialsSetAt == null) {
    if (pathname === SETUP_PATH) return null;
    const next =
      pathname === LOGIN_PATH ? new URLSearchParams(search).get('next') : here;
    return withNext(SETUP_PATH, next);
  }
  if (pathname === LOGIN_PATH || pathname === SETUP_PATH) return HOME_PATH;
  if (pathname === HOME_PATH) return getLandingPath(user.role);
  if (user.role === Role.TEACHER && isUnderPath(pathname, CLASSROOMS_PATH)) {
    return ACCOUNT_PATH;
  }
  return null;
}

/** Where `/` takes a User. A Teacher lands on `/account` until the `/manage` pages exist. */
function getLandingPath(role: SignedInUser['role']): string {
  switch (role) {
    case Role.STUDENT:
      return CLASSROOMS_PATH;
    case Role.TEACHER:
      return ACCOUNT_PATH;
  }
}
