import type { CmsExitStatus } from './cms-exit-status.interface';

/**
 * A sandboxed run's stats as a CMS v1.5.1 Worker returns them in a job's
 * `plus` (`cms/grading/steps/stats.py`).
 */
export interface CmsExecutionStats {
  /** CPU seconds. */
  readonly execution_time: number | null;
  readonly execution_wall_clock_time: number | null;
  /** Peak bytes. */
  readonly execution_memory: number | null;
  readonly exit_status: CmsExitStatus;
  /** The killing signal, when `exit_status` is `signal`. */
  readonly signal?: number;
  /** Compilation only: the compiler's output. */
  readonly stdout?: string;
  readonly stderr?: string;
}
