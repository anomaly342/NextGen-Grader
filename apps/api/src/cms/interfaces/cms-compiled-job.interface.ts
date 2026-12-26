import type { CmsCompilationJob } from './cms-compilation-job.interface';
import type { CmsExecutionStats } from './cms-execution-stats.interface';

/**
 * A CMS compilation job as the Worker sends it back; on success its
 * `executables` holds the compiled program.
 */
export interface CmsCompiledJob extends CmsCompilationJob {
  /** False when the sandbox itself failed: not the source's fault. */
  readonly success: boolean;
  readonly compilation_success: boolean | null;
  readonly plus: CmsExecutionStats | null;
}
