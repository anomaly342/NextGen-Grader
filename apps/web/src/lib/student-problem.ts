import { parsePathId } from '@repo/lib/url/parse-path-id';
import type { ModelRow } from '@repo/prisma';
import { cacheLife } from 'next/cache';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import type { Crumb } from '@/lib/breadcrumb';
import type { Problem, SubmissionItem } from '@/lib/problems';
import { getSectionPath } from '@/lib/section-path';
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
  const cookie = (await headers()).get('cookie');
  const client = new ServerClient(cookie);
  const [problem, submissions] = await Promise.all([
    fetchProblem(id),
    client.getSubmissions(id, submissionLimit),
  ]);
  if (!problem || !submissions) notFound();
  return { problem, submissions };
}

/**
 * The Problem alone, for the breadcrumb: null for any failure, which the page
 * itself reports. Server-only.
 */
export async function findStudentProblem(
  problemId: string,
): Promise<Problem | null> {
  const id = parsePathId(problemId);
  return id === null ? null : fetchProblem(id).catch(() => null);
}

/** The breadcrumb down to a Problem; the pages under it add their own crumb. */
export function getProblemCrumbs(
  { id, title }: Pick<Problem, 'id' | 'title'>,
  classroom: Pick<Problem['classroom'], 'id' | 'name' | 'sectionNumber'>,
): readonly Crumb[] {
  return [
    { label: 'Classrooms', href: '/classrooms' },
    { label: classroom.name, href: getSectionPath(classroom, 'overview') },
    { label: 'Problems', href: getSectionPath(classroom, 'problems') },
    { label: title, href: `/problems/${id}` },
  ];
}

/** `GET /problems/:id`, once per page request, as `fetchStudentClassroom`: the page and its breadcrumb share it. */
async function fetchProblem(
  id: ModelRow<'Problem'>['id'],
): Promise<Problem | null> {
  'use cache: private';
  cacheLife({ stale: Infinity });
  const cookie = (await headers()).get('cookie');
  return new ServerClient(cookie).getProblem(id);
}
