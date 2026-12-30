import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import type { ApiResponseOptions } from '@nestjs/swagger';
import { errorSchema } from '@/common/swagger/swagger.util';

/**
 * Lets a User have only one Submission in progress:
 * `Submission_userId_in_progress` in the contract; Prisma adds the hash.
 */
export const IN_PROGRESS_UNIQUE_INDEX =
  'Submission_userId_in_progress_ca6d2d0c';

/** The foreign key from a Submission to its Problem. */
export const SUBMISSION_PROBLEM_FOREIGN_KEY = 'Submission_problemId_fkey';

/** OpenAPI: the 404 of every `submissions/:id` route. */
export const SUBMISSION_NOT_FOUND_RESPONSE: ApiResponseOptions = {
  status: 404,
  description:
    "`SUBMISSION_NOT_FOUND`: no such Submission, or it is someone else's. `PROBLEM_NOT_FOUND`: its Problem is not assigned to the caller's Section, or has not opened yet.",
  schema: errorSchema(API_ERROR_CODE.SUBMISSION_NOT_FOUND),
};
