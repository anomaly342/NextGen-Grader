import type { ProblemProgress } from '@repo/lib/classroom/problem-progress';
import type { SubmitStatus } from '@repo/lib/classroom/submit-status';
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

/** One test case on the Problem page. */
export type ProblemTestcase = Pick<
  ModelRow<'Testcase'>,
  'position' | 'visibility' | 'timeLimitMs' | 'memoryLimitMb'
> & {
  /** Its share of the Problem's `maxScore`; may be a fraction. */
  readonly points: number;
  /** null when Hidden. */
  readonly input: string | null;
  /** The expected output; null when Hidden. */
  readonly output: string | null;
};

/** A Problem under the Student's Section's rules (`GET /problems/:id`). */
export type Problem = Pick<
  ModelRow<'Problem'>,
  | 'id'
  | 'title'
  | 'statement'
  | 'statementPdfSha1s'
  | 'timeLimitMs'
  | 'memoryLimitMb'
  | 'maxScore'
> &
  Pick<
    ModelRow<'SectionProblem'>,
    'problemKind' | 'allowLateSubmissions' | 'latePenaltyPct'
  > & {
    /** ISO UTC; null = never late. */
    readonly lateAfter: string | null;
    /** Whether the Student can submit now; not `OPEN` = the error code that says why not. */
    readonly submitStatus: SubmitStatus;
    readonly classroom: Pick<
      ModelRow<'Classroom'>,
      'id' | 'name' | 'language'
    > & {
      readonly sectionNumber: ModelRow<'Section'>['number'];
    };
    /** In order. */
    readonly testcases: readonly ProblemTestcase[];
  };

/** One of the Student's Submissions to a Problem (`GET /problems/:id/submissions`). */
export type SubmissionItem = Pick<ModelRow<'Submission'>, 'id' | 'status'> & {
  /** ISO UTC. */
  readonly createdAt: string;
  /** After the late rules; null until judged. */
  readonly score: number | null;
  readonly isLate: boolean;
};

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
