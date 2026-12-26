import type { ModelRow } from '@repo/prisma';

/** What a Section's assignment of a Problem says about late Submissions. */
export type LateRules = Pick<
  ModelRow<'SectionProblem'>,
  'lateAfter' | 'allowLateSubmissions' | 'latePenaltyPct'
>;
