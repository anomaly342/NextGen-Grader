import type { ModelRow } from '@repo/prisma';

/** A test case with only what a Student may see of it, and its `id` and `weight` for matching and scoring Results. */
export interface StudentTestcase extends Readonly<
  Pick<
    ModelRow<'Testcase'>,
    | 'id'
    | 'position'
    | 'visibility'
    | 'weight'
    | 'timeLimitMs'
    | 'memoryLimitMb'
  >
> {
  /** Its share of the Problem's `maxScore`; may be a fraction. */
  readonly points: number;
  /** null when Hidden. */
  readonly files: Readonly<
    Pick<ModelRow<'Testcase'>, 'inputDigest' | 'outputDigest'>
  > | null;
}
