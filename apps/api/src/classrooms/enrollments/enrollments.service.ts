import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import { normalizeJoinCode } from '@repo/lib/classroom/join-code';
import { db, type ModelRow } from '@repo/prisma';
import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { PageQueryDto } from '@/classrooms/classrooms/dto';
import { buildLikePattern } from '@/common/utils/build-like-pattern.util';
import { isConstraintViolation } from '@/common/utils/is-constraint-violation.util';
import { PrismaService } from '@/prisma/prisma.service';
import type {
  ClassmatesPageDto,
  ClassroomStudentsPageDto,
  JoinedClassroomDto,
  ListClassroomStudentsDto,
  MySectionDto,
} from './dto';
import {
  ENROLLMENT_CLASSROOM_FOREIGN_KEY,
  ENROLLMENT_SECTION_FOREIGN_KEY,
  ENROLLMENT_UNIQUE_CONSTRAINT,
} from './enrollments.constants';

/**
 * The Enrollments of Students in the Sections of Classrooms. Who may call each method
 * under `classrooms/:id` is checked before it runs, by `@ClassroomAccess` on the route.
 */
@Injectable()
export class EnrollmentsService {
  constructor(private readonly prismaService: PrismaService) {}

  /**
   * The number of the Section the Student is enrolled in. 404 CLASSROOM_NOT_FOUND
   * when another request removed the Enrollment after the access check.
   */
  async getMySection(
    userId: ModelRow<'User'>['id'],
    classroomId: ModelRow<'Classroom'>['id'],
  ): Promise<MySectionDto> {
    const enrollment = await this.prismaService.Enrollment.where({
      classroomId,
      userId,
    })
      .select('id')
      .include('section', (section) => section.select('number'))
      .first();
    if (!enrollment) {
      throw new NotFoundException({
        code: API_ERROR_CODE.CLASSROOM_NOT_FOUND,
        message: 'Classroom not found',
      });
    }
    // `section` is never null: `sectionId` is a required foreign key.
    return { sectionNumber: enrollment.section!.number };
  }

  /**
   * Enrolls the Student in the Section that has `typedJoinCode`, in any case and with spaces ignored.
   * 404 JOIN_CODE_INVALID when no Section has it. 409 JOINING_CLOSED when the Section is closed
   * to joining, CLASSROOM_CLOSED when the Classroom is closed, or ALREADY_ENROLLED when the
   * Student is in a Section of that Classroom already.
   */
  async joinClassroom(
    userId: ModelRow<'User'>['id'],
    typedJoinCode: ModelRow<'Section'>['joinCode'],
  ): Promise<JoinedClassroomDto> {
    const section = await this.prismaService.Section.where({
      joinCode: normalizeJoinCode(typedJoinCode),
    })
      .select('id', 'number', 'classroomId', 'joiningOpen')
      .include('classroom', (classroom) => classroom.select('closedAt'))
      .first();
    if (!section) {
      throw new NotFoundException({
        code: API_ERROR_CODE.JOIN_CODE_INVALID,
        message: 'No Section has this Join code',
      });
    }
    if (!section.joiningOpen) {
      throw new ConflictException({
        code: API_ERROR_CODE.JOINING_CLOSED,
        message: 'Joining is closed for this Section',
      });
    }
    // `classroom` is never null: `classroomId` is a required foreign key.
    if (section.classroom!.closedAt) {
      throw new ConflictException({
        code: API_ERROR_CODE.CLASSROOM_CLOSED,
        message: 'The Classroom is closed',
      });
    }
    const { id: sectionId, number: sectionNumber, classroomId } = section;
    try {
      await this.prismaService.Enrollment.create({
        classroomId,
        sectionId,
        userId,
      });
    } catch (error) {
      if (isConstraintViolation(error, ENROLLMENT_UNIQUE_CONSTRAINT)) {
        throw new ConflictException({
          code: API_ERROR_CODE.ALREADY_ENROLLED,
          message: 'Already enrolled in this Classroom',
        });
      }
      // Another request deleted the Section or the whole Classroom after the check.
      const isDeleted =
        isConstraintViolation(error, ENROLLMENT_SECTION_FOREIGN_KEY) ||
        isConstraintViolation(error, ENROLLMENT_CLASSROOM_FOREIGN_KEY);
      if (isDeleted) {
        throw new NotFoundException({
          code: API_ERROR_CODE.JOIN_CODE_INVALID,
          message: 'No Section has this Join code',
        });
      }
      throw error;
    }
    return { classroomId, sectionNumber };
  }

  /**
   * One page of the Classroom's Students whose email or Display name contains `searchInput`,
   * by Section number, then Display name. With `sectionNumber`, only that Section's.
   */
  async listClassroomStudents(
    classroomId: ModelRow<'Classroom'>['id'],
    { searchInput, sectionNumber, page, pageSize }: ListClassroomStudentsDto,
  ): Promise<ClassroomStudentsPageDto> {
    const pattern = buildLikePattern(searchInput);
    // Only a filter so far: nothing is sent to Postgres until `.all()` and `.aggregate()`.
    const enrollmentsQuery = this.prismaService.Enrollment.where(
      (enrollment, { fns }) => {
        const conditions = [
          enrollment.classroomId.eq(classroomId),
          enrollment.user.some(({ email, name }) =>
            fns.or(email.ilike(pattern), name.ilike(pattern)),
          ),
        ];
        if (sectionNumber !== undefined) {
          conditions.push(
            enrollment.section.some(({ number }) => number.eq(sectionNumber)),
          );
        }
        return fns.and(...conditions);
      },
    );
    const [enrollments, { total }] = await Promise.all([
      enrollmentsQuery
        .select('userId')
        .include('user', (user) => user.select('name', 'email', 'avatarUrl'))
        .include('section', (section) => section.select('number'))
        .orderBy([
          (enrollment) => enrollment.section.number.asc(),
          (enrollment) => enrollment.user.name.asc(),
          (enrollment) => enrollment.id.asc(),
        ])
        .limit(pageSize)
        .offset((page - 1) * pageSize)
        .all(),
      enrollmentsQuery.aggregate((aggregate) => ({ total: aggregate.count() })),
    ]);
    // Neither `user` nor `section` is ever null: both foreign keys are required.
    const items = enrollments.map(({ userId, user, section }) => ({
      userId,
      ...user!,
      sectionNumber: section!.number,
    }));
    return { items, page, pageSize, total };
  }

  /** One page of the Student's own Section, by Display name, without emails and User ids. */
  async listClassmates(
    classroomId: ModelRow<'Classroom'>['id'],
    sectionNumber: ModelRow<'Section'>['number'],
    { page, pageSize }: PageQueryDto,
  ): Promise<ClassmatesPageDto> {
    // Only a filter so far: nothing is sent to Postgres until `.all()` and `.aggregate()`.
    const enrollmentsQuery = this.prismaService.Enrollment.where({
      classroomId,
    }).where((enrollment) =>
      enrollment.section.some(({ number }) => number.eq(sectionNumber)),
    );
    const [enrollments, { total }] = await Promise.all([
      enrollmentsQuery
        .select('id')
        .include('user', (user) => user.select('name', 'avatarUrl'))
        .orderBy([
          (enrollment) => enrollment.user.name.asc(),
          (enrollment) => enrollment.id.asc(),
        ])
        .limit(pageSize)
        .offset((page - 1) * pageSize)
        .all(),
      enrollmentsQuery.aggregate((aggregate) => ({ total: aggregate.count() })),
    ]);
    // `user` is never null: `userId` is a required foreign key.
    const items = enrollments.map(({ user }) => user!);
    return { items, page, pageSize, total };
  }

  /**
   * Moves every one of `movedUserIds`, which are all different, to another Section of the same Classroom,
   * or none of them, even when joining or the Classroom is closed.
   * 404 STUDENT_NOT_FOUND when any of them has no Enrollment in the Classroom.
   * 422 SECTION_NOT_FOUND when the Classroom has no Section with that number.
   */
  async moveStudents(
    classroomId: ModelRow<'Classroom'>['id'],
    movedUserIds: readonly ModelRow<'User'>['id'][],
    sectionNumber: ModelRow<'Section'>['number'],
  ): Promise<void> {
    await db.transaction(async (tx) => {
      // Only a filter so far: nothing is sent to Postgres until `.all()` and `.updateAndCount()`.
      const enrollmentsQuery = tx.orm.public.Enrollment.where({
        classroomId,
      }).where(({ userId }) => userId.in(movedUserIds));
      // Locked in one order, so that two moves of the same Students wait for each other
      // instead of deadlocking. It also keeps them all enrolled until the write.
      const enrollments = await enrollmentsQuery
        .select('id')
        .orderBy((enrollment) => enrollment.id.asc())
        .forNoKeyUpdate()
        .all();
      if (enrollments.length < movedUserIds.length) {
        throw new NotFoundException({
          code: API_ERROR_CODE.STUDENT_NOT_FOUND,
          message: 'Student not found',
        });
      }
      const section = await tx.orm.public.Section.where({
        classroomId,
        number: sectionNumber,
      })
        .select('id')
        .first();
      if (!section) {
        throw new UnprocessableEntityException({
          code: API_ERROR_CODE.SECTION_NOT_FOUND,
          message: 'Section not found',
        });
      }
      try {
        await enrollmentsQuery.updateAndCount({ sectionId: section.id });
      } catch (error) {
        // Another request removed the Section after the check.
        if (isConstraintViolation(error, ENROLLMENT_SECTION_FOREIGN_KEY)) {
          throw new UnprocessableEntityException({
            code: API_ERROR_CODE.SECTION_NOT_FOUND,
            message: 'Section not found',
          });
        }
        throw error;
      }
    });
  }

  /**
   * Removes a Student from the Classroom; they may join again.
   * 404 STUDENT_NOT_FOUND when the removed User has no Enrollment in the Classroom.
   */
  async removeStudent(
    classroomId: ModelRow<'Classroom'>['id'],
    removedUserId: ModelRow<'User'>['id'],
  ): Promise<void> {
    const removedCount = await this.prismaService.Enrollment.where({
      classroomId,
      userId: removedUserId,
    }).deleteAndCount();
    if (!removedCount) {
      throw new NotFoundException({
        code: API_ERROR_CODE.STUDENT_NOT_FOUND,
        message: 'Student not found',
      });
    }
  }
}
