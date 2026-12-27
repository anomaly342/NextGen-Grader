import { PageBreadcrumb } from '@/components/common/page-breadcrumb';
import type { Crumb } from '@/lib/breadcrumb';
import { getProblemCrumbs } from '@/lib/student-problem';
import { findSubmission } from '@/lib/submission';

type SubmissionParams = Promise<{ submissionId: string }>;

/** The breadcrumb of `/submissions/<id>`. */
export default function SubmissionBreadcrumb({
  params,
}: {
  params: SubmissionParams;
}) {
  return <PageBreadcrumb items={getCrumbs(params)} parentCount={4} />;
}

/** The Problem's crumbs › the Submission. */
async function getCrumbs(
  params: SubmissionParams,
): Promise<readonly Crumb[] | null> {
  const { submissionId } = await params;
  const submission = await findSubmission(submissionId);
  if (!submission) return null;
  const { id, problem, classroom } = submission;
  return [
    ...getProblemCrumbs(problem, classroom),
    { label: `Submission #${id}`, href: `/submissions/${id}` },
  ];
}
