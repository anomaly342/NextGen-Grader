import type { GradeStatus } from '@repo/lib/classroom/grade-status';
import type { ProblemItemDto } from '@/problems/dto';

/** One of a Section's assignments, opened or not, with one Student's scores on it. */
export interface ScoredAssignment extends ProblemItemDto {
  /** The Grades tab's; the Problems tab shows `progress` and `isSolvedLate`. */
  readonly status: GradeStatus;
}
