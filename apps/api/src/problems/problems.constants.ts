import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import { AUTH_ERROR_CODE } from '@repo/lib/auth/error-codes';
import { SubmissionStatus } from '@repo/prisma';
import type { ApiResponseOptions } from '@nestjs/swagger';
import { errorSchema } from '@/common/swagger/swagger.util';

/** The folder of the file store that holds statement PDFs, each `<sha1>.pdf` (ADR 0009). */
export const STATEMENTS_FOLDER = 'statements';

/** A Submission waiting or being judged; a User has at most one (the unique index below). */
export const IN_PROGRESS_STATUSES = [
  SubmissionStatus.QUEUED,
  SubmissionStatus.COMPILING,
  SubmissionStatus.JUDGING,
] as const;

/** `Submission_userId_in_progress` in the contract; Prisma adds the hash. */
export const IN_PROGRESS_UNIQUE_INDEX =
  'Submission_userId_in_progress_ca6d2d0c';

/** OpenAPI: the 403 of every `problems/:id` and `submissions/:id` route. */
export const CREDENTIAL_SETUP_RESPONSE: ApiResponseOptions = {
  status: 403,
  description: 'Credential setup is not finished.',
  schema: errorSchema(AUTH_ERROR_CODE.CREDENTIAL_SETUP_REQUIRED),
};

/** OpenAPI: the 404 of every `problems/:id` route. */
export const PROBLEM_NOT_FOUND_RESPONSE: ApiResponseOptions = {
  status: 404,
  description:
    "No such Problem, or it is not assigned to the caller's Section, or it has not opened yet; every case answers the same.",
  schema: errorSchema(API_ERROR_CODE.PROBLEM_NOT_FOUND),
};
