import type { ModelRow } from '@repo/prisma';

/** What judging needs of a test case. */
export type JudgedTestcase = Pick<
  ModelRow<'Testcase'>,
  | 'inputDigest'
  | 'outputDigest'
  | 'visibility'
  | 'timeLimitMs'
  | 'memoryLimitMb'
>;
