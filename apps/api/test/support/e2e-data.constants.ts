/** A Classroom body with only the required fields. */
export const MINIMAL_CLASSROOM = {
  courseCode: '010123120',
  name: 'Programming Fundamentals',
  academicYear: 2569,
  semester: 'FIRST',
} as const;

/** A late time, and Submission times on either side of it. */
export const LATE_AFTER = new Date('2026-10-20T16:59:00.000Z');
export const BEFORE_LATE = new Date('2026-10-20T16:00:00.000Z');
export const AFTER_LATE = new Date('2026-10-21T03:00:00.000Z');

/** The password every e2e User sets in Credential setup. */
export const PASSWORD = 'password123';
