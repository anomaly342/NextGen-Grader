import type { Submission } from '@repo/lib/submission/submission';
import { parsePathId } from '@repo/lib/url/parse-path-id';
import { cacheLife } from 'next/cache';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import { ServerClient } from '@/lib/server-client';

/**
 * The signed-in Student's own Submission whose id is `submissionId` (the
 * URL's text), and its source code. Shows the not-found page when the id is
 * not one the API accepts or the API has no such Submission for them.
 * Server-only.
 */
export async function getSubmission(submissionId: string): Promise<{
  readonly submission: Submission;
  readonly source: string;
}> {
  const id = parsePathId(submissionId);
  if (id === null) notFound();
  const cookie = (await headers()).get('cookie');
  const client = new ServerClient(cookie);
  const [submission, source] = await Promise.all([
    fetchSubmission(id),
    client.getSubmissionSource(id),
  ]);
  if (submission === null || source === null) notFound();
  return { submission, source };
}

/**
 * The Submission alone, for the breadcrumb: null for any failure, which the
 * page itself reports. Server-only.
 */
export async function findSubmission(
  submissionId: string,
): Promise<Submission | null> {
  const id = parsePathId(submissionId);
  return id === null ? null : fetchSubmission(id).catch(() => null);
}

/** `GET /submissions/:id`, once per page request, as `fetchStudentClassroom`: the page and its breadcrumb share it. */
async function fetchSubmission(
  id: Submission['id'],
): Promise<Submission | null> {
  'use cache: private';
  cacheLife({ stale: Infinity });
  const cookie = (await headers()).get('cookie');
  return new ServerClient(cookie).getSubmission(id);
}
