import type { Submission } from '@repo/lib/submission/submission';
import { parsePathId } from '@repo/lib/url/parse-path-id';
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
  const client = new ServerClient((await headers()).get('cookie'));
  const [submission, source] = await Promise.all([
    client.getSubmission(id),
    client.getSubmissionSource(id),
  ]);
  if (submission === null || source === null) notFound();
  return { submission, source };
}
