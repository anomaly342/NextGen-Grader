import type { CmsCompiledJob } from './cms-compiled-job.interface';
import type { CmsEvaluatedJob } from './cms-evaluated-job.interface';

/** Any job as a Worker sends it back. */
export type CmsReturnedJob = CmsCompiledJob | CmsEvaluatedJob;
