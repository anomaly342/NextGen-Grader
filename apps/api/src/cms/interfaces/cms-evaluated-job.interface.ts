import type { ModelRow } from '@repo/prisma';
import type { CmsEvaluationJob } from './cms-evaluation-job.interface';
import type { CmsExecutionStats } from './cms-execution-stats.interface';

/** A CMS evaluation job as the Worker sends it back. */
export interface CmsEvaluatedJob extends CmsEvaluationJob {
  /** False when the sandbox itself failed: not the program's fault. */
  readonly success: boolean;
  /** `"1.0"` when the output matched, `"0.0"` otherwise; null on a sandbox failure. */
  readonly outcome: string | null;
  readonly plus: CmsExecutionStats | null;
  /** The program's output, when `get_output` was set. */
  readonly user_output?: ModelRow<'FsObject'>['digest'] | null;
}
