import type { Metadata } from 'next';
import { SubmissionRows } from '@/components/problem/submission-rows';
import { getStudentProblem } from '@/lib/student-problem';

export const metadata: Metadata = {
  title: 'My Submissions · NextGen Grader',
};

/** `/problems/<id>/submissions`: all of the Student's Submissions to the Problem, newest first. */
export default async function ProblemSubmissionsRoute({
  params,
}: {
  params: Promise<{ problemId: string }>;
}) {
  const { problemId } = await params;
  const { problem, submissions } = await getStudentProblem(problemId);
  return (
    <main className="mx-auto flex w-full max-w-350 flex-1 flex-col gap-4 px-3 pt-4 pb-6 md:px-5 md:pb-5">
      <h1 className="px-1 text-2xl leading-tight font-medium tracking-[-0.01em] md:text-[28px]">
        My Submissions
      </h1>
      <div className="bg-card shadow-card rounded-xl px-4 py-3 md:px-6 md:py-4 [&_li:first-child]:border-t-0">
        <SubmissionRows submissions={submissions} maxScore={problem.maxScore} />
      </div>
    </main>
  );
}
