import { PageBreadcrumb } from '@/components/common/page-breadcrumb';
import type { Crumb } from '@/lib/breadcrumb';
import { findStudentProblem, getProblemCrumbs } from '@/lib/student-problem';

type ProblemParams = Promise<{ problemId: string }>;

/** The breadcrumb of `/problems/<id>/submissions`. */
export default function ProblemSubmissionsBreadcrumb({
  params,
}: {
  params: ProblemParams;
}) {
  return <PageBreadcrumb items={getCrumbs(params)} parentCount={4} />;
}

/** The Problem's crumbs › My Submissions. */
async function getCrumbs(
  params: ProblemParams,
): Promise<readonly Crumb[] | null> {
  const { problemId } = await params;
  const problem = await findStudentProblem(problemId);
  if (!problem) return null;
  return [
    ...getProblemCrumbs(problem, problem.classroom),
    { label: 'My Submissions', href: `/problems/${problem.id}/submissions` },
  ];
}
