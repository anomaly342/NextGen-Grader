/**
 * Where a Student stands on a Problem, worked out by the API from their
 * Submissions: a Try passed every test case, at least one Try, or no Try.
 */
export const PROBLEM_PROGRESS = ['SOLVED', 'TRIED', 'NOT_TRIED'] as const;

/** One of `PROBLEM_PROGRESS`. */
export type ProblemProgress = (typeof PROBLEM_PROGRESS)[number];
