import { SubmissionStatus } from '@repo/prisma/enums';
import type { Submission, SubmissionResult } from './submission.ts';

/** The statuses of a Submission that is still to be judged. */
export const IN_PROGRESS_STATUSES: readonly SubmissionStatus[] = [
  SubmissionStatus.QUEUED,
  SubmissionStatus.COMPILING,
  SubmissionStatus.JUDGING,
];

/** Whether a Submission is still to be judged while no judge is running. */
export function isWaitingForJudge(
  status: SubmissionStatus,
  hasHealthyWorker: Submission['hasHealthyWorker'],
): boolean {
  return IN_PROGRESS_STATUSES.includes(status) && !hasHealthyWorker;
}

/**
 * A Judge error's points on the test cases that were judged, before the late
 * rules. Only to show, never a score. null when none was judged, and for any
 * other status.
 */
export function getPointsSoFar(
  status: SubmissionStatus,
  testcases: readonly {
    readonly result: Pick<SubmissionResult, 'earnedPoints'> | null;
  }[],
): number | null {
  if (status !== SubmissionStatus.JUDGE_ERROR) return null;
  const results = testcases.flatMap(({ result }) => result ?? []);
  if (results.length === 0) return null;
  return results.reduce((sum, { earnedPoints }) => sum + earnedPoints, 0);
}
