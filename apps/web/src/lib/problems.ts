import type { ProblemProgress } from '@repo/lib/classroom/problem-progress';
import type { GradingMode, ModelRow } from '@repo/prisma';
import { parseAsStringLiteral } from 'nuqs';

/** One opened Section assignment with the Student's scores (`GET /classrooms/:id/sections/:n/problems`). */
export type ProblemItem = Pick<
  ModelRow<'SectionProblem'>,
  'problemId' | 'problemKind' | 'position'
> &
  Pick<ModelRow<'Problem'>, 'title' | 'maxScore'> & {
    /** ISO UTC; null = never late. */
    readonly lateAfter: string | null;
    /** null = no Try yet. */
    readonly bestScore: number | null;
    readonly progress: ProblemProgress;
    /** "Solved late": every passing Try was late while late Submissions are closed, so they score 0. */
    readonly isSolvedLate: boolean;
  };

/** The Problems tab's data: the Section's opened assignments and how the Classroom grades them. */
export interface Problems {
  readonly gradingMode: GradingMode;
  /** null in `ALL_MANDATORY`. */
  readonly optionalTarget: ModelRow<'Classroom'>['optionalTarget'];
  /** The Optional Best scores added up, capped at `optionalTarget`; null when `optionalTarget` is null. */
  readonly optionalPoints: number | null;
  /** Mandatory first, then Optional, each in the Teacher's order. */
  readonly items: readonly ProblemItem[];
}

/** The orders the Problems tab offers: the Teacher's, or late time soonest first. */
const PROBLEM_ORDERS = ['default', 'due'] as const;

/** One of `PROBLEM_ORDERS`. */
export type ProblemOrder = (typeof PROBLEM_ORDERS)[number];

/** The `?order=` URL state, for nuqs: null when missing or invalid, so the page can fill in the saved one. */
export const PROBLEM_ORDER_PARSER = parseAsStringLiteral(PROBLEM_ORDERS);

/** The `localStorage` entry holding the chosen order (`{ order }`): one per browser, shared by every Section. */
export const PROBLEMS_STORAGE_KEY = 'problems-settings';

/**
 * One group's Problems in `order`: the Teacher's (`position`), or `due`, late
 * time soonest first with Problems without one last, ties in the Teacher's order.
 */
export function sortProblems(
  problems: readonly ProblemItem[],
  order: ProblemOrder,
): ProblemItem[] {
  const byPosition = [...problems].sort((a, b) => a.position - b.position);
  if (order === 'default') return byPosition;
  return byPosition.sort((a, b) => compareLateTimes(a.lateAfter, b.lateAfter));
}

/** Sort order of two late times: soonest first, none last; equal ones (both none too) are a tie. */
function compareLateTimes(a: string | null, b: string | null): number {
  if (a === b) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return Date.parse(a) - Date.parse(b);
}
