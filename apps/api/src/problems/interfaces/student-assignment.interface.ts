import type { ModelRow } from '@repo/prisma';

/** A Problem assigned to the caller's Section and already open, with that Section's late rules. */
export interface StudentAssignment extends Pick<
  ModelRow<'SectionProblem'>,
  'problemKind' | 'lateAfter' | 'allowLateSubmissions' | 'latePenaltyPct'
> {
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
