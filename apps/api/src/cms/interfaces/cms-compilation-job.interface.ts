import type { CmsJobFields } from './cms-job-fields.interface';

/** A CMS compilation job as the API sends it. */
export interface CmsCompilationJob extends CmsJobFields {
  readonly type: 'compilation';
}
