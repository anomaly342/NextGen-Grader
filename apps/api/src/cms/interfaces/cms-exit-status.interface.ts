import type { CMS_EXIT_STATUS } from '@/cms/cms.constants';

/** One of a run's CMS exit statuses. */
export type CmsExitStatus =
  (typeof CMS_EXIT_STATUS)[keyof typeof CMS_EXIT_STATUS];
