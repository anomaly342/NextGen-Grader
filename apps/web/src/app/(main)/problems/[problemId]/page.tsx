import type { Metadata } from 'next';
import { ProblemPage } from '@/components/problem/problem-page';
import { getStudentProblem } from '@/lib/student-problem';

export const metadata: Metadata = { title: 'Problem · NextGen Grader' };

/** How many Submissions the page shows; "View all submissions" opens the rest. */
const NEWEST_SUBMISSIONS = 3;

/**
 * `/problems/<id>`: the statement, test cases, limits and late rules, the
 * upload, and the Student's newest Submissions.
 */
export default async function ProblemRoute({
  params,
}: {
  params: Promise<{ problemId: string }>;
}) {
  const { problemId } = await params;
  const { problem, submissions } = await getStudentProblem(
    problemId,
    NEWEST_SUBMISSIONS,
  );
  return (
    <ProblemPage problem={problem} submissions={submissions} now={new Date()} />
  );
}
