import type { ModelRow } from '@repo/prisma';

/** What running a test case needs. */
export type JudgedTestcase = Pick<
  ModelRow<'Testcase'>,
  'inputDigest' | 'outputDigest' | 'timeLimitMs' | 'memoryLimitMb'
>;
