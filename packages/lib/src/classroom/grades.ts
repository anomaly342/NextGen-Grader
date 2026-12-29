import type { ModelRow } from '@repo/prisma';
import { GradingMode, ProblemKind } from '@repo/prisma/enums';
import type { GradeStatus } from './grade-status.ts';
import { formatPoints } from './points.ts';

/** One opened assignment on the Grades tab (an item of `GET /classrooms/:id/sections/:n/grades`). */
export type GradeItem = Pick<
  ModelRow<'SectionProblem'>,
  'problemId' | 'problemKind' | 'position'
> &
  Pick<ModelRow<'Problem'>, 'title' | 'maxScore'> & {
    /** null = no Try yet. */
    readonly bestScore: number | null;
    readonly status: GradeStatus;
  };

/** The Optional (or bonus) part of a Student's grade. */
export interface OptionalGrade {
  /** The most this part is worth. */
  readonly points: number;
  /** The sum of Best scores that fills `points`. */
  readonly target: number;
  /** What the Student has of `points`. */
  readonly share: number;
}

/** A Student's grades (`GET /classrooms/:id/sections/:n/grades`). The shares are not rounded. */
export type Grades = Pick<
  ModelRow<'Classroom'>,
  'gradingMode' | 'mandatoryPoints'
> & {
  readonly mandatoryShare: number;
  /** null in `ALL_MANDATORY`. */
  readonly optional: OptionalGrade | null;
  /** null outside `MANDATORY_AND_OPTIONAL`. */
  readonly total: number | null;
  /** Mandatory first, then Optional, each in the Teacher's order. */
  readonly items: readonly GradeItem[];
};

/** One number at the top of the Grades tab, in words: "Mandatory 12.0 / 15". */
export interface GradeFigure {
  readonly part: 'TOTAL' | 'MANDATORY' | 'OPTIONAL';
  readonly label: string;
  readonly amount: string;
  readonly outOf: string;
}

/** How a part's points are worked out, with the Student's own numbers. */
interface ShareWorking {
  /** `240 of 300 pts earned`, or `320 pts earned, target 500`. */
  readonly earned: string;
  /** `240 / 300 × 15 = 12.0`, or that the Optional target is passed. */
  readonly result: string;
}

/** One part of a Student's grade: what it is worth, and the opened assignments behind it. */
export interface GradePart {
  readonly problemKind: ProblemKind;
  /** "Mandatory", "Optional", or "Bonus" in `MANDATORY_AND_BONUS`. */
  readonly title: string;
  /** The most this part is worth. */
  readonly points: number;
  /** What the Student has of `points`, as the API works it out. */
  readonly share: number;
  /** The Best scores added up, no Try being 0. */
  readonly score: number;
  /** The max scores added up. */
  readonly maxScore: number;
  /** null when no Problem of this part has opened. */
  readonly working: ShareWorking | null;
  /** In the Teacher's order. */
  readonly items: readonly GradeItem[];
}

/** Points of the course grade: always one decimal. */
const SHARE_FORMAT = new Intl.NumberFormat('en-US', {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** Works out the Mandatory points in words, from the sums over the opened Mandatory assignments. */
function getMandatoryWorking(
  bestScoreSum: number,
  maxScoreSum: number,
  mandatoryPoints: number,
  mandatoryShare: number,
): ShareWorking {
  const best = formatPoints(bestScoreSum);
  const max = formatPoints(maxScoreSum);
  return {
    earned: `${best} of ${max} pts earned`,
    result: `${best} / ${max} × ${mandatoryPoints} = ${SHARE_FORMAT.format(mandatoryShare)}`,
  };
}

/** Works out the Optional (or bonus) points in words, from the sum over the opened Optional assignments. */
function getOptionalWorking(
  bestScoreSum: number,
  optional: OptionalGrade,
): ShareWorking {
  const best = formatPoints(bestScoreSum);
  const target = formatPoints(optional.target);
  const share = SHARE_FORMAT.format(optional.share);
  return {
    earned: `${best} pts earned, target ${target}`,
    result:
      bestScoreSum > optional.target
        ? `Target passed, so full ${share}`
        : `${best} / ${target} × ${optional.points} = ${share}`,
  };
}

/** What the grading mode calls its Optional part. */
function getOptionalLabel(gradingMode: GradingMode): string {
  return gradingMode === GradingMode.MANDATORY_AND_BONUS ? 'Bonus' : 'Optional';
}

/** The parts a grading mode has, Mandatory first. */
export function getGradeParts({
  gradingMode,
  mandatoryPoints,
  mandatoryShare,
  optional,
  items,
}: Grades): GradePart[] {
  const { MANDATORY: mandatoryItems = [], OPTIONAL: optionalItems = [] } =
    Object.groupBy(items, ({ problemKind }) => problemKind);
  const mandatorySums = sumScores(mandatoryItems);
  const mandatoryWorking =
    mandatoryItems.length === 0
      ? null
      : getMandatoryWorking(
          mandatorySums.score,
          mandatorySums.maxScore,
          mandatoryPoints,
          mandatoryShare,
        );
  const mandatoryPart: GradePart = {
    problemKind: ProblemKind.MANDATORY,
    title: 'Mandatory',
    points: mandatoryPoints,
    share: mandatoryShare,
    ...mandatorySums,
    working: mandatoryWorking,
    items: mandatoryItems,
  };
  if (!optional) return [mandatoryPart];
  const optionalSums = sumScores(optionalItems);
  const optionalWorking =
    optionalItems.length === 0
      ? null
      : getOptionalWorking(optionalSums.score, optional);
  return [
    mandatoryPart,
    {
      problemKind: ProblemKind.OPTIONAL,
      title: getOptionalLabel(gradingMode),
      points: optional.points,
      share: optional.share,
      ...optionalSums,
      working: optionalWorking,
      items: optionalItems,
    },
  ];
}

/** The Best scores (no Try = 0) and the max scores added up. */
function sumScores(
  items: readonly GradeItem[],
): Pick<GradePart, 'score' | 'maxScore'> {
  let score = 0;
  let maxScore = 0;
  for (const item of items) {
    score += item.bestScore ?? 0;
    maxScore += item.maxScore;
  }
  return { score, maxScore };
}

/** The figures a grading mode shows, the main one first. */
export function getGradeFigures({
  gradingMode,
  mandatoryPoints,
  mandatoryShare,
  optional,
  total,
}: Omit<Grades, 'items'>): GradeFigure[] {
  const mandatoryFigure: GradeFigure = {
    part: 'MANDATORY',
    label: 'Mandatory',
    amount: SHARE_FORMAT.format(mandatoryShare),
    outOf: `/ ${mandatoryPoints}`,
  };
  if (!optional) return [mandatoryFigure];
  const optionalLabel = getOptionalLabel(gradingMode);
  if (gradingMode === GradingMode.MANDATORY_AND_BONUS) {
    return [
      mandatoryFigure,
      {
        part: 'OPTIONAL',
        label: optionalLabel,
        amount: `+${SHARE_FORMAT.format(optional.share)}`,
        outOf: `(max ${optional.points})`,
      },
    ];
  }
  return [
    {
      part: 'TOTAL',
      label: 'Total',
      amount: SHARE_FORMAT.format(total ?? 0),
      outOf: `/ ${mandatoryPoints + optional.points}`,
    },
    mandatoryFigure,
    {
      part: 'OPTIONAL',
      label: optionalLabel,
      amount: SHARE_FORMAT.format(optional.share),
      outOf: `/ ${optional.points}`,
    },
  ];
}
