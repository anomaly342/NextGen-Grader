import type TestAgent from 'supertest/lib/agent';
import type { SubmissionDto } from '@/submissions/dto';

/** The Student's Submission as they see it. */
export async function getSubmission(
  student: TestAgent,
  submissionId: number,
): Promise<SubmissionDto> {
  const { body } = (await student
    .get(`/api/submissions/${submissionId}`)
    .expect(200)) as { body: SubmissionDto };
  return body;
}
