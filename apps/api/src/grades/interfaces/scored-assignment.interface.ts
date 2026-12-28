import type { ModelRow } from '@repo/prisma';
import type { GradeItemDto } from '@/grades/dto';

/** One of a Section's opened assignments, with one Student's scores on it as both tabs need them. */
export interface ScoredAssignment
  extends GradeItemDto, Pick<ModelRow<'SectionProblem'>, 'lateAfter'> {}
