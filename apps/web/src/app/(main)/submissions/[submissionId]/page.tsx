import type { Metadata } from 'next';
import { SubmissionPage } from '@/components/submission/submission-page';
import { getSubmission } from '@/lib/submission';

export const metadata: Metadata = { title: 'Submission · NextGen Grader' };

/** `/submissions/<id>`: one of the Student's own Submissions, live while it is judged, with its code. */
export default async function SubmissionRoute({
  params,
}: {
  params: Promise<{ submissionId: string }>;
}) {
  const { submissionId } = await params;
  const { submission, source } = await getSubmission(submissionId);
  return <SubmissionPage submission={submission} source={source} />;
}
