import type { ModelRow } from '@repo/prisma';

/**
 * The fields every CMS job dict carries, sent and returned (CMS v1.5.1
 * `Job.export_to_dict`). Files, managers and executables map a file name to
 * its `fsobjects` digest.
 */
export interface CmsJobFields {
  readonly operation: null;
  readonly task_type: 'Batch';
  readonly task_type_parameters: readonly unknown[];
  /** The CMS language name, e.g. `C++17 / g++`. */
  readonly language: string;
  readonly multithreaded_sandbox: boolean;
  readonly files: Readonly<Record<string, ModelRow<'FsObject'>['digest']>>;
  readonly managers: Readonly<Record<string, ModelRow<'FsObject'>['digest']>>;
  readonly executables: Readonly<
    Record<string, ModelRow<'FsObject'>['digest']>
  >;
}
