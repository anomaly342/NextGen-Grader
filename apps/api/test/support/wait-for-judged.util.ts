import type TestAgent from 'supertest/lib/agent';
import type { SubmissionDto } from '@/submissions/dto';
import { IN_PROGRESS_STATUSES } from '@/submissions/submissions.constants';
import { getSubmission } from './get-submission.util';

const JUDGED_TIMEOUT_MS = 3000;
const POLL_INTERVAL_MS = 20;

/** The Submission once it is finished, or as it still is after `JUDGED_TIMEOUT_MS`. */
export async function waitForJudged(
  student: TestAgent,
  submissionId: number,
): Promise<SubmissionDto> {
  const deadline = Date.now() + JUDGED_TIMEOUT_MS;
  let submission = await getSubmission(student, submissionId);
  while (
    IN_PROGRESS_STATUSES.some((status) => status === submission.status) &&
    Date.now() < deadline
  ) {
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    submission = await getSubmission(student, submissionId);
  }
  return submission;
}
