import type { CmsCompilationJob } from './cms-compilation-job.interface';
import type { CmsEvaluationJob } from './cms-evaluation-job.interface';

/** Any job the API sends a Worker. */
export type CmsJob = CmsCompilationJob | CmsEvaluationJob;
