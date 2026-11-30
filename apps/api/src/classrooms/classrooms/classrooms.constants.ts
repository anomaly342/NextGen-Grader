import { GradingMode } from '@repo/prisma';

/** Course code length after trimming. */
export const COURSE_CODE_MIN_LENGTH = 1;
export const COURSE_CODE_MAX_LENGTH = 20;

/**
 * 1–20 characters once leading and trailing whitespace is trimmed:
 * non-space at both ends of the trimmed part.
 */
export const COURSE_CODE_PATTERN = /^\s*(\S|\S.{0,18}\S)\s*$/;

/** Has at least one non-space character; a name must not be blank. */
export const NOT_BLANK_PATTERN = /\S/;

/** Largest academic year accepted (Buddhist Era, four digits). */
export const ACADEMIC_YEAR_MAX = 9999;

/** Every grading amount (Mandatory points, Optional points, Optional target) is above 0. */
export const GRADING_POINTS_MIN = 1;

/** The unique constraint that makes a User a ClassroomTeacher of a Classroom at most once. */
export const CLASSROOM_TEACHER_UNIQUE_CONSTRAINT =
  'ClassroomTeacher_classroomId_userId_key';

/** How many items a page of a paginated list holds. */
export const DEFAULT_PAGE_SIZE = 20;
export const MAX_PAGE_SIZE = 100;

/** What My Classrooms can be sorted by. */
export const MY_CLASSROOMS_SORTS = [
  'term',
  'courseCode',
  'name',
  'joinedAt',
] as const;

/** Which way a list is sorted. */
export const SORT_ORDERS = ['asc', 'desc'] as const;

/** Mandatory points of a Classroom created without them (the column's default). */
export const DEFAULT_MANDATORY_POINTS = 15;

/** Grading mode of a Classroom created without one (the column's default). */
export const DEFAULT_GRADING_MODE = GradingMode.ALL_MANDATORY;
