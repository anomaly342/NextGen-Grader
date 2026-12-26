/** The BullMQ queue of Submissions to judge, oldest first. */
export const JUDGE_QUEUE_NAME = 'judge';

export const JUDGE_JOB_NAME = 'judge';

/**
 * How long a compilation waits for its reply before it is a failure: more than
 * CMS's default compile wall-clock limit (2 × 10 s + 1 s). Compiling runs no
 * test case, so the time-limit formula does not apply.
 */
export const COMPILATION_REPLY_TIMEOUT_MS = 30_000;

/** Added to every evaluation's reply timeout (2 × time limit × test cases + 10 s). */
export const EVALUATION_REPLY_MARGIN_MS = 10_000;

/**
 * Evaluation replies wait this many times the CPU time limit: CMS's
 * wall-clock limit for a run is about 2 × the time limit.
 */
export const EVALUATION_REPLY_TIME_LIMIT_FACTOR = 2;
