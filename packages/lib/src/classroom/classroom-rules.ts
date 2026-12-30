import { GradingMode } from '@repo/prisma/enums';
import { PG_INT4_MAX } from '../url/parse-path-id.ts';

/**
 * Classroom rules: what a Teacher may enter when creating or editing a
 * Classroom. The web forms show the messages from here. In the API, the DTOs use
 * the constants with their own decorators, and ClassroomsService refuses
 * settings that do not fit the grading mode with the message from here. The API
 * has the final say.
 */

/** Course code length after trimming. */
export const COURSE_CODE_MIN_LENGTH = 1;
export const COURSE_CODE_MAX_LENGTH = 20;

/**
 * 1–20 characters once leading and trailing whitespace is trimmed:
 * non-space at both ends of the trimmed part.
 */
export const COURSE_CODE_PATTERN = /^\s*(\S|\S.{0,18}\S)\s*$/;

/** Has at least one non-space character; a course code or name must not be blank. */
export const NOT_BLANK_PATTERN = /\S/;

/** Academic years accepted (Buddhist Era, at most four digits). */
export const ACADEMIC_YEAR_MIN = 1;
export const ACADEMIC_YEAR_MAX = 9999;

/** Every grading amount (Mandatory points, Optional points, Optional target) is above 0 and fits its `int4` column. */
export const GRADING_POINTS_MIN = 1;
export const GRADING_POINTS_MAX = PG_INT4_MAX;

/** The message for the first rule `courseCode` breaks, or nothing when it follows them all. */
export function getCourseCodeError(courseCode: string): string | undefined {
  if (!NOT_BLANK_PATTERN.test(courseCode)) return 'Enter a course code.';
  if (!COURSE_CODE_PATTERN.test(courseCode)) {
    return `Use at most ${COURSE_CODE_MAX_LENGTH} characters.`;
  }
  return undefined;
}

/** The message when a Classroom's `name` is blank, or nothing when it is not. */
export function getClassroomNameError(name: string): string | undefined {
  return NOT_BLANK_PATTERN.test(name) ? undefined : 'Enter a name.';
}

/** The message for the first rule `academicYear` breaks (null = left empty), or nothing when it follows them all. */
export function getAcademicYearError(
  academicYear: number | null,
): string | undefined {
  if (academicYear === null) return 'Enter the academic year.';
  return getRangeError(academicYear, ACADEMIC_YEAR_MIN, ACADEMIC_YEAR_MAX);
}

/** The message for the first rule `mandatoryPoints` breaks (null = left empty), or nothing when it follows them all. */
export function getMandatoryPointsError(
  mandatoryPoints: number | null,
): string | undefined {
  if (mandatoryPoints === null) return 'Enter the Mandatory points.';
  return getRangeError(mandatoryPoints, GRADING_POINTS_MIN, GRADING_POINTS_MAX);
}

/**
 * The message for the first rule an Optional amount breaks (null = left
 * empty), or nothing when it follows them all. All-mandatory takes no
 * Optional points and no Optional target; the other two modes need both.
 */
export function getOptionalAmountError(
  amount: number | null,
  gradingMode: GradingMode,
  amountName: 'Optional points' | 'Optional target',
): string | undefined {
  if (gradingMode === GradingMode.ALL_MANDATORY) {
    return amount === null
      ? undefined
      : `All-mandatory takes no ${amountName}.`;
  }
  if (amount === null) return `Enter the ${amountName}.`;
  return getRangeError(amount, GRADING_POINTS_MIN, GRADING_POINTS_MAX);
}

/** The message when `value` is not a whole number from `min` to `max`, or nothing when it is. */
function getRangeError(
  value: number,
  min: number,
  max: number,
): string | undefined {
  if (Number.isInteger(value) && value >= min && value <= max) return undefined;
  return `Use a whole number from ${min} to ${max}.`;
}
