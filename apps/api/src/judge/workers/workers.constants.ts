/** How long a Worker that refused (busy for another API instance) is left alone. */
export const REFUSED_WORKER_WAIT_MS = 1000;

/** Retries of a Submission's failed job groups before it is a Judge error. A Worker that does not answer uses none. */
export const MAX_JUDGE_RETRIES = 3;

/**
 * Sends of one job group without a reply before its Submission is a Judge
 * error, so that code that crashes every Worker cannot hold them forever.
 */
export const MAX_UNANSWERED_SENDS = 10;

/** Failures in a row that make a Worker unhealthy: it gets no work until it answers a ping. */
export const UNHEALTHY_AFTER_FAILURES = 2;

export const PING_INTERVAL_MS = 30_000;

/** How long a ping waits for its echo. */
export const PING_TIMEOUT_MS = 5000;
