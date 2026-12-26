import type { SubmissionResult } from './submission.ts';

const MS_PER_SECOND = 1000;

const KB_PER_MB = 1024;

/** A run's peak memory as shown next to its limit: `3.2 MB`. */
export function formatMemory(memoryKb: SubmissionResult['memoryKb']): string {
  return `${Number((memoryKb / KB_PER_MB).toFixed(1))} MB`;
}

/** A run's CPU time as shown next to its limit: `12 ms`, or `1.5 s` from a second up. */
export function formatRunTime(timeMs: SubmissionResult['timeMs']): string {
  if (timeMs < MS_PER_SECOND) return `${timeMs} ms`;
  return `${Number((timeMs / MS_PER_SECOND).toFixed(1))} s`;
}
