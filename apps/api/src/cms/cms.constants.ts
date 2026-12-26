import { Language } from '@repo/prisma';

/** Ends every CMS RPC message, in both directions (`cms/io/rpc.py`). */
export const CMS_RPC_TERMINATOR = '\r\n';

/** CMS's `MAX_MESSAGE_SIZE`, terminator included: 1 MiB. */
export const CMS_RPC_MAX_MESSAGE_BYTES = 1024 * 1024;

/**
 * Part of the error a busy Worker answers with (CMS v1.5.1 `Worker.py`):
 * another API instance holds it, so try the next Worker. Not a failure.
 */
export const CMS_BUSY_REFUSAL = 'declined because of acquired lock';

/** Each Classroom language's name in CMS v1.5.1 (`docs/ops/judge-vm.md`). */
export const CMS_LANGUAGE_NAMES = {
  [Language.C11]: 'C11 / gcc',
  [Language.CPP17]: 'C++17 / g++',
  [Language.JAVA]: 'Java / JDK',
  [Language.PYTHON3]: 'Python 3 / CPython',
} as const satisfies Record<Language, string>;

/** Batch task type: no grader, stdin/stdout (empty file names), output compared by `diff`. */
export const CMS_BATCH_PARAMETERS = ['alone', ['', ''], 'diff'] as const;

/**
 * Every `exit_status` a run can have in CMS v1.5.1 (`cms/grading/Sandbox.py`).
 * None is for memory: CMS ignores isolate's `cg-oom-killed`, so an
 * out-of-memory kill arrives as a signal.
 */
export const CMS_EXIT_STATUS = {
  OK: 'ok',
  TIMEOUT: 'timeout',
  WALL_TIMEOUT: 'wall timeout',
  SIGNAL: 'signal',
  NONZERO_RETURN: 'nonzero return',
  SANDBOX_ERROR: 'sandbox error',
} as const;

/**
 * A crash (signal or nonzero return) whose peak memory reaches this share of
 * the limit is a Memory limit. Out-of-memory runs often peak just under the
 * limit: a failed allocation (C++ `bad_alloc`, Python `MemoryError`) is never
 * counted.
 */
export const MEMORY_LIMIT_CRASH_SHARE = 0.9;

/** A Batch `outcome` (a string such as `"1.0"`) of 1: `diff` found the output matched. */
export const CMS_OUTCOME_MATCHED = 1;

/** Characters of compiler output kept on the Submission (16 KB). */
export const COMPILER_MESSAGE_MAX_LENGTH = 16 * 1024;

/** CMS takes and reports times in seconds. */
export const MS_PER_SECOND = 1000;

/** `memoryLimitMb` is in MiB; CMS takes bytes. */
export const BYTES_PER_MB = 1024 * 1024;

/** `Result.memoryKb` is in KiB; CMS reports bytes. */
export const BYTES_PER_KB = 1024;

/** What the API sends a Worker's `echo`: any text comes back unchanged. */
export const CMS_ECHO_TEXT = 'ping';

/** The source's file name in a job; CMS replaces `%l` with the language's extension. */
export const CMS_SOURCE_CODENAME = 'Main.%l';
