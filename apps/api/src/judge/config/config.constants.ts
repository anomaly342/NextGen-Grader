/** One `JUDGE_VMS` entry: `host:firstPort:count`. */
export const JUDGE_VMS_ENTRY_PATTERN = /^([^:\s]+):(\d+):(\d+)$/;

export const MAX_TCP_PORT = 65535;

/** Test cases per evaluation job group when `JUDGE_BATCH_SIZE` is unset. */
export const DEFAULT_JUDGE_BATCH_SIZE = 1;
