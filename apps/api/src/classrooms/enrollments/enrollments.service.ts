import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import { normalizeJoinCode } from '@repo/lib/classroom/join-code';
import type { ModelRow } from '@repo/prisma';
import {
  ConflictException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import type { PageQueryDto } from '@/classrooms/classrooms/dto/page-query.dto';
import { isConstraintViolation } from '@/common/utils/is-constraint-violation.util';
import { PrismaService } from '@/prisma/prisma.service';
import type { ClassmatesPageDto } from './dto/classmates-page.dto';
import type { ClassroomStudentsPageDto } from './dto/classroom-students-page.dto';
import type { JoinedClassroomDto } from './dto/joined-classroom.dto';
import type { MySectionDto } from './dto/my-section.dto';
import type { SectionStudentsPageDto } from './dto/section-students-page.dto';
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

  /** One page of every Student of the Classroom, by Section number, then Display name. */
  async listClassroomStudents(
    classroomId: ModelRow<'Classroom'>['id'],
    { page, pageSize }: PageQueryDto,
  ): Promise<ClassroomStudentsPageDto> {
    // Only a filter so far: nothing is sent to Postgres until `.all()` and `.aggregate()`.
    const enrollmentsQuery = this.prismaService.Enrollment.where({
      classroomId,
    });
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

  /** One page of one Section's Students, by Display name, as its ClassroomTeachers see them. */
  async listSectionStudents(
    classroomId: ModelRow<'Classroom'>['id'],
    sectionNumber: ModelRow<'Section'>['number'],
    { page, pageSize }: PageQueryDto,
  ): Promise<SectionStudentsPageDto> {
    // Only a filter so far: nothing is sent to Postgres until `.all()` and `.aggregate()`.
    const enrollmentsQuery = this.prismaService.Enrollment.where({
      classroomId,
    }).where((enrollment) =>
      enrollment.section.some(({ number }) => number.eq(sectionNumber)),
    );
    const [enrollments, { total }] = await Promise.all([
      enrollmentsQuery
        .select('userId')
        .include('user', (user) => user.select('name', 'email', 'avatarUrl'))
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
    const items = enrollments.map(({ userId, user }) => ({ userId, ...user! }));
    return { items, page, pageSize, total };
  }

  /** One page of the Student's own Section, by Display name, without emails and User ids. */
  async listClassmates(
    classroomId: ModelRow<'Classroom'>['id'],
    sectionNumber: ModelRow<'Section'>['number'],
    pageQuery: PageQueryDto,
  ): Promise<ClassmatesPageDto> {
    const sectionStudentsPage = await this.listSectionStudents(
      classroomId,
      sectionNumber,
      pageQuery,
    );
    const classmates = sectionStudentsPage.items.map(({ name, avatarUrl }) => ({
      name,
      avatarUrl,
    }));
    return { ...sectionStudentsPage, items: classmates };
  }

  /**
   * Moves a Student to another Section of the same Classroom, even when joining or the Classroom is closed.
   * 404 STUDENT_NOT_FOUND when the moved User has no Enrollment in the Classroom.
   * 422 SECTION_NOT_FOUND when the Classroom has no Section with that number.
   */
  async moveStudent(
    classroomId: ModelRow<'Classroom'>['id'],
    movedUserId: ModelRow<'User'>['id'],
    sectionNumber: ModelRow<'Section'>['number'],
  ): Promise<void> {
    const enrollment = await this.prismaService.Enrollment.where({
      classroomId,
      userId: movedUserId,
    })
      .select('id')
      .first();
    if (!enrollment) {
      throw new NotFoundException({
        code: API_ERROR_CODE.STUDENT_NOT_FOUND,
        message: 'Student not found',
      });
    }
    const section = await this.prismaService.Section.where({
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
      const movedCount = await this.prismaService.Enrollment.where({
        id: enrollment.id,
      }).updateAndCount({ sectionId: section.id });
      // Another request removed the Student after the check.
      if (!movedCount) {
        throw new NotFoundException({
          code: API_ERROR_CODE.STUDENT_NOT_FOUND,
          message: 'Student not found',
        });
      }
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
