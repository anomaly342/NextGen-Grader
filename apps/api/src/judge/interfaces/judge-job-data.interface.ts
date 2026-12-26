import type { ModelRow } from '@repo/prisma';

/** The data of one BullMQ judging job: the Submission to judge. */
export interface JudgeJobData {
  readonly submissionId: ModelRow<'Submission'>['id'];
}
