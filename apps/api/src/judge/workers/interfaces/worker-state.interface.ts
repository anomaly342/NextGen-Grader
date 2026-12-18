import type { JudgeWorker } from './judge-worker.interface';

/** What this API instance knows about one Worker; kept in memory only. */
export interface WorkerState {
  readonly worker: JudgeWorker;
  /** Running a job group of ours, or recently refused one (busy for another instance). */
  isBusy: boolean;
  consecutiveFailures: number;
  /** Set while the Worker is unhealthy: pings it until it answers. */
  pingTimer: NodeJS.Timeout | null;
}
