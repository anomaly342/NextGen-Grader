import { GradingMode } from '@repo/prisma';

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
