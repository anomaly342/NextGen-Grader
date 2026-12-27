import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import { SubmissionStatus } from '@repo/prisma';
import type { ApiResponseOptions } from '@nestjs/swagger';
import { errorSchema } from '@/common/swagger/swagger.util';

/** A Submission waiting or being judged; a User has at most one (the unique index below). */
export const IN_PROGRESS_STATUSES = [
  SubmissionStatus.QUEUED,
  SubmissionStatus.COMPILING,
  SubmissionStatus.JUDGING,
] as const;

/** `Submission_userId_in_progress` in the contract; Prisma adds the hash. */
export const IN_PROGRESS_UNIQUE_INDEX =
  'Submission_userId_in_progress_ca6d2d0c';

/** How much of a test case's input or output a Student sees on a Submission. */
export const MAX_SHOWN_TEXT_BYTES = 4096;

/** OpenAPI: the 404 of every `submissions/:id` route. */
export const SUBMISSION_NOT_FOUND_RESPONSE: ApiResponseOptions = {
  status: 404,
  description:
    "`SUBMISSION_NOT_FOUND`: no such Submission, or it is someone else's. `PROBLEM_NOT_FOUND`: its Problem is not assigned to the caller's Section, or has not opened yet.",
  schema: errorSchema(API_ERROR_CODE.SUBMISSION_NOT_FOUND),
};
