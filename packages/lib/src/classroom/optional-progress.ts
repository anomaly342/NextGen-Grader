import { GradingMode } from '@repo/prisma/enums';
import { formatPoints } from './points.ts';

/** The Optional progress line beside the Optional heading, in two parts. */
export interface OptionalProgressText {
  /** `120 of 300 pts`. */
  readonly amount: string;
  /** `reach 300 pts for full Optional points`, or that it is reached. */
  readonly goal: string;
  /** The Optional score is at or above the target: the line shows it done. */
  readonly isReached: boolean;
}

/** Writes the Optional score, which may be above the Optional target, against it, worded for the grading mode. */
export function getOptionalProgressText(
  gradingMode: GradingMode,
  optionalScore: number,
  target: number,
): OptionalProgressText {
  const isReached = optionalScore >= target;
  return {
    amount: `${formatPoints(optionalScore)} of ${target} pts`,
    goal: getGoal(gradingMode, isReached, target),
    isReached,
  };
}

/** How far to go, or that the target is reached: a bonus in `MANDATORY_AND_BONUS`, Optional points otherwise. */
function getGoal(
  gradingMode: GradingMode,
  isReached: boolean,
  target: number,
): string {
  if (gradingMode === GradingMode.MANDATORY_AND_BONUS) {
    return isReached
      ? 'full bonus reached'
      : `reach ${target} pts for the full bonus`;
  }
  return isReached
    ? 'full Optional points reached'
    : `reach ${target} pts for full Optional points`;
}
