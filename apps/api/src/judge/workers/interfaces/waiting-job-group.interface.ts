import type { CmsJob } from '@/cms/interfaces';
import type { SubmissionJudging } from './submission-judging.interface';
import type { WorkerState } from './worker-state.interface';

/** A job group waiting for a free Worker or for one's reply, with its retry record. */
export interface WaitingJobGroup {
  readonly jobs: readonly CmsJob[];
  readonly timeoutMs: number;
  /** Workers it failed on: a retry goes elsewhere if another is free. */
  readonly failedOn: Set<WorkerState>;
  /** How often it was sent to a Worker that then gave no reply. */
  unansweredSends: number;
  /** Shared with the Submission's other job groups. */
  readonly judging: SubmissionJudging;
  readonly resolve: (jobs: unknown[]) => void;
  readonly reject: (err: Error) => void;
}
