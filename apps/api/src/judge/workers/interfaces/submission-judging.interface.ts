import type { ModelRow } from '@repo/prisma';

/**
 * One Submission's judging, shared by all its job groups: queue order and the
 * retry limit are per Submission, not per group.
 */
export interface SubmissionJudging {
  /** Ids grow in arrival order, so a lower id's groups go first. */
  readonly submissionId: ModelRow<'Submission'>['id'];
  /** Failures across every job group, the compilation included. */
  failures: number;
}
