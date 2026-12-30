/** The BullMQ queue of Submissions to judge, oldest first. */
export const JUDGE_QUEUE_NAME = 'judge';

export const JUDGE_JOB_NAME = 'judge';

/** The foreign key from a Result to its Submission. */
export const RESULT_SUBMISSION_FOREIGN_KEY = 'Result_submissionId_fkey';

/**
 * What every judging job has in common. `attempts` is how often a Submission
 * is judged before it is a Judge error, when judging fails for another reason
 * than the CMS Workers, such as a Postgres error; a run that ends because the
 * API closes uses one too, but is never a Judge error. `delay` is the wait
 * before it is judged again, in milliseconds. A failed job is removed, because
 * BullMQ ignores a new one while a job with the same `jobId` exists.
 */
export const JUDGE_JOB_OPTIONS = {
  attempts: 3,
  backoff: { type: 'fixed', delay: 10_000 },
  removeOnComplete: true,
  removeOnFail: true,
} as const;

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
