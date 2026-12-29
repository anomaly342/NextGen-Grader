import type { ModelRow } from '@repo/prisma';
import type { WorkersError } from '@/judge/workers/classes/workers-error.class';

/**
 * One Submission's judging, shared by all its job groups: queue order and the
 * retry limit are per Submission, not per group.
 */
export interface SubmissionJudging {
  /** Ids grow in arrival order, so a lower id's groups go first. */
  readonly submissionId: ModelRow<'Submission'>['id'];
  /** Failures the Workers answered with, across every job group, the compilation included. */
  failures: number;
  /** Set once the Submission is a Judge error: none of its groups is sent or resolved again. */
  error: WorkersError | null;
}
