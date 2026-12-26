import type { ModelRow } from '@repo/prisma';
import type { CmsJobFields } from './cms-job-fields.interface';

/** A CMS evaluation job (one test case) as the API sends it. */
export interface CmsEvaluationJob extends CmsJobFields {
  readonly type: 'evaluation';
  /** The test case's input. */
  readonly input: ModelRow<'FsObject'>['digest'];
  /** The expected output. */
  readonly output: ModelRow<'FsObject'>['digest'];
  /** CPU seconds. */
  readonly time_limit: number;
  /** Bytes. */
  readonly memory_limit: number;
  /** True to have the Worker store the program's output in `fsobjects`. */
  readonly get_output: boolean;
  readonly only_execution: false;
}
