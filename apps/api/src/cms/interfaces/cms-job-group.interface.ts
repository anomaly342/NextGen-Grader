/** A CMS job group dict (CMS v1.5.1 `JobGroup.export_to_dict`). */
export interface CmsJobGroup<TJob> {
  readonly jobs: readonly TJob[];
}
