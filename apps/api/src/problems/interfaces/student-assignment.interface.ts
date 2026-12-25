import type { ModelRow } from '@repo/prisma';
import type { LateRules } from './late-rules.interface';

/** A Problem assigned to the caller's Section and already open, with that Section's late rules. */
export interface StudentAssignment
  extends LateRules, Pick<ModelRow<'SectionProblem'>, 'problemKind'> {
  /** The caller's own Section. */
  readonly section: Pick<ModelRow<'Section'>, 'number'>;
  readonly problem: Pick<
    ModelRow<'Problem'>,
    | 'id'
    | 'title'
    | 'statement'
    | 'statementPdfSha1s'
    | 'timeLimitMs'
    | 'memoryLimitMb'
    | 'maxScore'
  >;
  readonly classroom: Pick<
    ModelRow<'Classroom'>,
    'id' | 'name' | 'language' | 'closedAt'
  >;
}
