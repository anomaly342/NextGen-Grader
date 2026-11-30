import type { ModelRow } from '@repo/prisma';

/** What My Classrooms reads of a ClassroomTeacher or an Enrollment. */
export interface MembershipRow {
  readonly createdAt: Date;
  /** Never null (`classroomId` is a required foreign key); the ORM types every N:1 include as nullable. */
  readonly classroom: Pick<
    ModelRow<'Classroom'>,
    | 'id'
    | 'courseCode'
    | 'name'
    | 'academicYear'
    | 'semester'
    | 'language'
    | 'closedAt'
  > | null;
}
