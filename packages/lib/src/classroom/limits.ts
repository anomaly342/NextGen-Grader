import type { ModelRow } from '@repo/prisma';

/** A time and a memory limit as shown, `1.5 s` and `256 MB`, or null for one that is null. */
export function formatLimits(
  timeLimitMs: ModelRow<'Testcase'>['timeLimitMs'],
  memoryLimitMb: ModelRow<'Testcase'>['memoryLimitMb'],
): { timeLimit: string | null; memoryLimit: string | null } {
  return {
    timeLimit: timeLimitMs === null ? null : `${timeLimitMs / 1000} s`,
    memoryLimit: memoryLimitMb === null ? null : `${memoryLimitMb} MB`,
  };
}
