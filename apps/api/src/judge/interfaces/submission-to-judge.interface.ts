import type { ModelRow } from '@repo/prisma';
import type { JudgedTestcase } from './judged-testcase.interface';

/** A Submission with what judging it needs, read in one query. */
export interface SubmissionToJudge extends Pick<
  ModelRow<'Submission'>,
  'id' | 'userId' | 'sourceDigest'
> {
  readonly problem: Pick<
    ModelRow<'Problem'>,
    'timeLimitMs' | 'memoryLimitMb' | 'maxScore' | 'testsVersion'
  > & {
    readonly classroom: Pick<ModelRow<'Classroom'>, 'language'>;
    /** In `position` order. */
    readonly testcases: readonly (JudgedTestcase &
      Pick<
        ModelRow<'Testcase'>,
        'id' | 'position' | 'visibility' | 'weight'
      >)[];
  };
}
