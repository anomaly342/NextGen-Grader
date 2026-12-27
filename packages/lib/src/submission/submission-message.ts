import { SubmissionStatus, Verdict } from '@repo/prisma/enums';
import { formatPoints } from '../classroom/points.ts';
import type {
  Submission,
  SubmissionResult,
  SubmissionTestcase,
} from './submission.ts';
import { isWaitingForJudge } from './submission-progress.ts';

/** Why late work has no points once late Submissions are closed for the Problem. */
export const LATE_CLOSED_MESSAGE =
  'Late Submissions are closed for this Problem, so late work scores 0.';

/** What the sentence depends on. */
type DescribedSubmission = Pick<
  Submission,
  'status' | 'rawScore' | 'isLate' | 'hasHealthyWorker'
> & {
  readonly problem: Pick<
    Submission['problem'],
    'allowLateSubmissions' | 'latePenaltyPct'
  >;
  readonly testcases: readonly (Pick<SubmissionTestcase, 'position'> & {
    readonly result: Pick<SubmissionResult, 'verdict'> | null;
  })[];
};

/** Past this many, a Judge error counts its test cases instead of naming them. */
const MAX_NAMED_TESTCASES = 3;

/** `#1, #2 and #3`. */
const LIST_FORMAT = new Intl.ListFormat('en-GB');

/** The sentence under a Submission's status: what is happening, or what the score comes from. */
export function getSubmissionMessage(submission: DescribedSubmission): string {
  if (isWaitingForJudge(submission.status, submission.hasHealthyWorker)) {
    return 'No judge is running right now. Your Submission is saved and will be judged as soon as one is back. You can leave this page and come back later.';
  }
  switch (submission.status) {
    case SubmissionStatus.QUEUED:
      return 'In line to be judged. You can come back later.';
    case SubmissionStatus.COMPILING:
    case SubmissionStatus.JUDGING:
      return 'Results show up as each test case finishes.';
    case SubmissionStatus.COMPILE_ERROR:
      return "This is not a Try, so it doesn't count against you.";
    case SubmissionStatus.JUDGE_ERROR:
      return getJudgeErrorMessage(submission.testcases);
    case SubmissionStatus.DONE:
      return getDoneMessage(submission);
  }
}

/** How many test cases were accepted, and what being late does to the score. */
function getDoneMessage({
  rawScore,
  isLate,
  problem: { allowLateSubmissions, latePenaltyPct },
  testcases,
}: DescribedSubmission): string {
  if (isLate && !allowLateSubmissions) {
    return LATE_CLOSED_MESSAGE;
  }
  const acceptedCount = testcases.filter(
    ({ result }) => result?.verdict === Verdict.ACCEPTED,
  ).length;
  const accepted =
    acceptedCount === testcases.length
      ? 'Every test case was accepted'
      : `${acceptedCount} of ${testcases.length} test cases were accepted`;
  if (!isLate || latePenaltyPct === 0) return `${accepted}.`;
  return `${accepted}, for ${formatPoints(rawScore ?? 0)} pts. It was sent late, so ${latePenaltyPct}% is taken off.`;
}

/** Which test cases have no Result, and who can do something about it. */
function getJudgeErrorMessage(
  testcases: DescribedSubmission['testcases'],
): string {
  const missing = testcases.filter(({ result }) => result === null);
  const names = missing.map(({ position }) => `#${position}`);
  if (missing.length === 0 || missing.length === testcases.length) {
    return "Your Submission couldn't be judged. Not your fault, your Teacher can rerun it.";
  }
  if (missing.length === 1) {
    return `Test case ${names[0]} couldn't be judged. Not your fault, your Teacher can rerun it.`;
  }
  const subject =
    missing.length > MAX_NAMED_TESTCASES
      ? `${missing.length} test cases`
      : `Test cases ${LIST_FORMAT.format(names)}`;
  return `${subject} couldn't be judged. Not your fault, your Teacher can rerun them.`;
}
