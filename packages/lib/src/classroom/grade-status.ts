/**
 * Where a Student stands on one opened assignment, worked out by the API from
 * their Submissions, for the Problems and Grades tabs. Solved: a Try passed
 * every test case. The first that applies, in this order:
 * - `NOT_TRIED`: no Try.
 * - `SOLVED_LATE`: solved only by late work, which scores 0 because late
 *   Submissions are closed.
 * - `LATE_NOT_COUNTED`: not solved, and the Best score is 0 because late
 *   Submissions are closed.
 * - `SOLVED_LATE_COUNTED`, `TRIED_LATE_COUNTED`: solved or not, and the Best
 *   score comes from late work, less the late penalty.
 * - `SOLVED`, `TRIED`: solved or not, with a Best score from on-time work.
 */
export const GRADE_STATUS = {
  NOT_TRIED: 'NOT_TRIED',
  SOLVED_LATE: 'SOLVED_LATE',
  LATE_NOT_COUNTED: 'LATE_NOT_COUNTED',
  SOLVED_LATE_COUNTED: 'SOLVED_LATE_COUNTED',
  TRIED_LATE_COUNTED: 'TRIED_LATE_COUNTED',
  SOLVED: 'SOLVED',
  TRIED: 'TRIED',
} as const;

/** One of `GRADE_STATUS`. */
export type GradeStatus = (typeof GRADE_STATUS)[keyof typeof GRADE_STATUS];
