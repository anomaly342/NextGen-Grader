/** How many Students one request can move or remove. */
export const MAX_STUDENTS_PER_REQUEST = 500;

/** The unique constraint that gives a Student at most one Enrollment per Classroom (ADR 0006). */
export const ENROLLMENT_UNIQUE_CONSTRAINT = 'Enrollment_classroomId_userId_key';

/** The foreign key from an Enrollment to its Classroom. */
export const ENROLLMENT_CLASSROOM_FOREIGN_KEY = 'Enrollment_classroomId_fkey';

/** The foreign key from an Enrollment to its Section, which also keeps the stored Classroom the Section's. */
export const ENROLLMENT_SECTION_FOREIGN_KEY =
  'Enrollment_sectionId_classroomId_fkey';
