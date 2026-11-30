import type { ModelOrderAccessor, OrderByItem } from '@repo/prisma';

/**
 * `orderBy` callbacks that fit a ClassroomTeacher and an Enrollment alike: they
 * use only columns both have.
 */
export type MembershipOrder = readonly ((
  membership: Pick<
    ModelOrderAccessor<'Enrollment'>,
    'createdAt' | 'classroomId' | 'classroom'
  >,
) => OrderByItem)[];
