import { getAuthRedirect } from '@repo/lib/auth/auth-redirect';
import { parsePathId } from '@repo/lib/url/parse-path-id';
import { NextResponse, type NextRequest } from 'next/server';
import { getSectionPath, SECTION_TABS } from '@/lib/section-path';
import { ServerClient } from '@/lib/server-client';

/**
 * A Classroom URL a Student opens: `/classrooms/<id>`, `…/sections/<n>` or
 * `…/sections/<n>/<tab>`, the tab one of `SECTION_TABS`. Captures the id, the
 * number and the tab as URL text.
 */
const CLASSROOM_PATH_PATTERN = new RegExp(
  `^/classrooms/([^/]+)(?:/sections/([^/]+)(?:/(${SECTION_TABS.join('|')}))?)?$`,
);

/**
 * Checks every page navigation against `GET /auth/me` and sends the User to
 * `/login`, `/setup`, `/` or their landing page as `getAuthRedirect` decides,
 * then keeps a Student on their own Section of a Classroom. It only routes;
 * the API still checks the session on every call.
 */
export async function proxy(request: NextRequest): Promise<NextResponse> {
  const { pathname, search } = request.nextUrl;
  const client = new ServerClient(request.headers.get('cookie'));
  const user = await client.getMe();
  const redirectPath = getAuthRedirect({ pathname, search, user });
  if (redirectPath !== null) {
    return NextResponse.redirect(new URL(redirectPath, request.url));
  }
  const match = CLASSROOM_PATH_PATTERN.exec(pathname);
  if (!match) return NextResponse.next();
  return sendToOwnSection(request, client, match);
}

/**
 * The Student's own Section, on the tab the URL names (Overview when none),
 * from one `GET /classrooms/:id/my-section`: the request goes on when the URL
 * is already that, else a redirect. When the number does not load (an id the
 * API refuses, 404, any other failure), the Section route renders this URL
 * instead, so its not-found or error page shows here.
 */
async function sendToOwnSection(
  request: NextRequest,
  client: ServerClient,
  match: RegExpExecArray,
): Promise<NextResponse> {
  // The pattern always captures the id; the number and the tab are optional.
  const [pathname, classroomId = '', sectionNumber = '0', tab] = match;
  // The pattern captures only real tabs; none means Overview.
  const tabToShow =
    SECTION_TABS.find((sectionTab) => sectionTab === tab) ?? 'overview';
  const id = parsePathId(classroomId);
  if (id !== null) {
    // Any failure is left to the Section route, which loads the Classroom and shows it.
    const ownNumber = await client.getMySectionNumber(id).catch(() => null);
    if (ownNumber !== null) {
      const ownPath = getSectionPath(
        { id, sectionNumber: ownNumber },
        tabToShow,
      );
      if (ownPath === pathname) return NextResponse.next();
      return NextResponse.redirect(new URL(ownPath, request.url));
    }
  }
  // Section 0 never exists; the Section route shows not-found or the error before it checks the number.
  const sectionPath = `/classrooms/${classroomId}/sections/${sectionNumber}/${tabToShow}`;
  return NextResponse.rewrite(new URL(sectionPath, request.url));
}

/** Which requests the proxy runs on. */
export const config = {
  matcher: [
    // Pages only: not the `/api` rewrite, Next's own files or files with an extension.
    '/((?!api/|_next/static|_next/image|.*\\.[^/]+$).*)',
  ],
};
