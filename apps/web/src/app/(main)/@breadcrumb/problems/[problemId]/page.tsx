import { PageBreadcrumb } from '@/components/common/page-breadcrumb';
import type { Crumb } from '@/lib/breadcrumb';
import { findStudentProblem, getProblemCrumbs } from '@/lib/student-problem';

type ProblemParams = Promise<{ problemId: string }>;

/** The breadcrumb of `/problems/<id>`. */
export default function ProblemBreadcrumb({
  params,
}: {
  params: ProblemParams;
}) {
  return <PageBreadcrumb items={getCrumbs(params)} parentCount={3} />;
}

/** Classrooms › the Classroom › Problems › the Problem. */
async function getCrumbs(
  params: ProblemParams,
): Promise<readonly Crumb[] | null> {
  const { problemId } = await params;
  const problem = await findStudentProblem(problemId);
  return problem && getProblemCrumbs(problem, problem.classroom);
}
