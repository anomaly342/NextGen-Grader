import type {
  Submission,
  SubmissionResult,
  SubmissionTestcase,
} from './submission.ts';

/** The Socket.IO events a Student gets about their own Submissions, each sent once the change is saved. */
export const SUBMISSION_EVENT = {
  STATUS: 'submission:status',
  RESULT: 'submission:result',
} as const;

/** `SUBMISSION_EVENT.STATUS`: the Submission has a new status. */
export interface SubmissionStatusEvent {
  readonly submissionId: Submission['id'];
  readonly status: Submission['status'];
}

/** `SUBMISSION_EVENT.RESULT`: the test case at `position` was judged. */
export interface SubmissionResultEvent {
  readonly submissionId: Submission['id'];
  readonly position: SubmissionTestcase['position'];
  readonly result: SubmissionResult;
}

/** `submission` with the event's Result on its test case; a Result also means that a judge is running. */
export function addResult(
  submission: Submission,
  { position, result }: SubmissionResultEvent,
): Submission {
  return {
    ...submission,
    hasHealthyWorker: true,
    testcases: submission.testcases.map((testcase) =>
      testcase.position === position ? { ...testcase, result } : testcase,
    ),
  };
}
