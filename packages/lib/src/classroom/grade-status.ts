/**
 * One assignment on the Grades tab in one word, worked out by the API. The
 * first that applies, in this order:
 * - `NOT_OPEN`: its open time has not passed.
 * - `SOLVED_LATE`: solved only by late work, which scores 0 because late
 *   Submissions are closed.
 * - `LATE_NOT_COUNTED`: not solved, and the Best score is 0 because late
 *   Submissions are closed.
 * - `LATE_COUNTED`: the Best score comes from late work, less the late penalty.
 * - `SOLVED`, `TRIED`, `NOT_TRIED`: as in `PROBLEM_PROGRESS`.
 */
export const GRADE_STATUS = {
  NOT_OPEN: 'NOT_OPEN',
  SOLVED_LATE: 'SOLVED_LATE',
  LATE_NOT_COUNTED: 'LATE_NOT_COUNTED',
  LATE_COUNTED: 'LATE_COUNTED',
  SOLVED: 'SOLVED',
  TRIED: 'TRIED',
  NOT_TRIED: 'NOT_TRIED',
} as const;

/** One of `GRADE_STATUS`. */
export type GradeStatus = (typeof GRADE_STATUS)[keyof typeof GRADE_STATUS];
