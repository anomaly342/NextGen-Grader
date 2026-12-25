import type { ModelRow } from '@repo/prisma';

/** A time and a memory limit as shown, `1.5 s` and `256 MB`, leaving out one that is null. */
export function formatLimits(
  timeLimitMs: ModelRow<'Testcase'>['timeLimitMs'],
  memoryLimitMb: ModelRow<'Testcase'>['memoryLimitMb'],
): string[] {
  const limits: string[] = [];
  if (timeLimitMs !== null) limits.push(`${timeLimitMs / 1000} s`);
  if (memoryLimitMb !== null) limits.push(`${memoryLimitMb} MB`);
  return limits;
}
