import { parsePathId } from '@repo/lib/url/parse-path-id';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import type { Problem, SubmissionItem } from '@/lib/problems';
import { ServerClient } from '@/lib/server-client';

/**
 * The Problem whose id is `problemId` (the URL's text) and the signed-in
 * Student's Submissions to it (the newest `submissionLimit`, or all), newest
 * first. Shows the not-found page when the id is not one the API accepts or
 * the API answers 404 `PROBLEM_NOT_FOUND`. Server-only.
 */
export async function getStudentProblem(
  problemId: string,
  submissionLimit?: number,
): Promise<{
  readonly problem: Problem;
  readonly submissions: readonly SubmissionItem[];
}> {
  const id = parsePathId(problemId);
  if (id === null) notFound();
  const client = new ServerClient((await headers()).get('cookie'));
  const [problem, submissions] = await Promise.all([
    client.getProblem(id),
    client.getSubmissions(id, submissionLimit),
  ]);
  if (!problem || !submissions) notFound();
  return { problem, submissions };
}
