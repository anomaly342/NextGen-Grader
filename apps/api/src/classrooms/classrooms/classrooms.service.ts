import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import { db, GradingMode, Role, type ModelRow } from '@repo/prisma';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import {
  CLASSROOM_TEACHER_UNIQUE_CONSTRAINT,
  DEFAULT_GRADING_MODE,
} from './classrooms.constants';
import {
  ENROLLMENT_CLASSROOM_FOREIGN_KEY,
  ENROLLMENT_SECTION_FOREIGN_KEY,
} from '@/classrooms/enrollments/enrollments.constants';
import { ClockService } from '@/clock/clock.service';
import { isConstraintViolation } from '@/common/utils/is-constraint-violation.util';
import { PrismaService } from '@/prisma/prisma.service';
import type { SessionUser } from '@/sessions/interfaces/session-user.interface';
import type { ClassroomTeacherViewDto } from './dto/classroom-teacher-view.dto';
import type { CreateClassroomDto } from './dto/create-classroom.dto';
import type { CreatedClassroomDto } from './dto/created-classroom.dto';
import type { ListMyClassroomsDto } from './dto/list-my-classrooms.dto';
import type { MyClassroomsPageDto } from './dto/my-classrooms-page.dto';
import type { SearchTeacherCandidatesDto } from './dto/search-teacher-candidates.dto';
import type { StudentTeachersDto } from './dto/student-teachers.dto';
import type { StudentViewDto } from './dto/student-view.dto';
import type { TeacherCandidatesPageDto } from './dto/teacher-candidates-page.dto';
import type { UpdateClassroomDto } from './dto/update-classroom.dto';
import type { MembershipOrder } from './interfaces/membership-order.interface';

/**
 * Classrooms and their ClassroomTeachers. Access is by membership: a caller
 * with no tie to a Classroom gets the same 404 as for one that does not exist.
 */
@Injectable()
export class ClassroomsService {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly clockService: ClockService,
  ) {}

  /**
   * Creates a Classroom owned by `userId`, who also becomes its first
   * ClassroomTeacher, in one transaction. Fields left out take the column defaults.
   * 400 GRADING_SETTINGS_INVALID when the settings do not fit the grading mode.
   */
  createClassroom(
    userId: ModelRow<'User'>['id'],
    body: CreateClassroomDto,
  ): Promise<CreatedClassroomDto> {
    const problem = this.findGradingSettingsProblem({
      gradingMode: body.gradingMode ?? DEFAULT_GRADING_MODE,
      optionalPoints: body.optionalPoints ?? null,
      optionalTarget: body.optionalTarget ?? null,
    });
    if (problem) {
      throw new BadRequestException({
        code: API_ERROR_CODE.GRADING_SETTINGS_INVALID,
        message: problem,
      });
    }
    return db.transaction(async (tx) => {
      const classroom = await tx.orm.public.Classroom.select('id').create({
        ...body,
        courseCode: body.courseCode.trim().toUpperCase(),
        ownerId: userId,
        createdById: userId,
      });
      await tx.orm.public.ClassroomTeacher.create({
        classroomId: classroom.id,
        userId,
      });
      return { id: classroom.id };
    });
  }

  /**
   * One page of the Classrooms where a Teacher is a ClassroomTeacher, or where a
   * Student has an Enrollment; closed ones too unless `includeClosed` is false.
   */
  listMyClassrooms(
    { id: userId, role }: SessionUser,
    query: ListMyClassroomsDto,
  ): Promise<MyClassroomsPageDto> {
    if (role === Role.TEACHER) return this.listTaughtClassrooms(userId, query);
    return this.listEnrolledClassrooms(userId, query);
  }

  /**
   * The Classroom as its ClassroomTeacher or its enrolled Student sees it, open
   * or closed.
   * 404 CLASSROOM_NOT_FOUND when it does not exist or `userId` is neither.
   */
  async getClassroom(
    userId: ModelRow<'User'>['id'],
    classroomId: ModelRow<'Classroom'>['id'],
  ): Promise<ClassroomTeacherViewDto | StudentViewDto> {
    const classroomTeacher = await this.prismaService.ClassroomTeacher.where({
      classroomId,
      userId,
    })
      .select('id')
      .include('classroom', (classroom) =>
        classroom
          .select(
            'id',
            'courseCode',
            'name',
            'description',
            'academicYear',
            'semester',
            'language',
            'gradingMode',
            'mandatoryPoints',
            'optionalPoints',
            'optionalTarget',
            'closedAt',
            'createdAt',
            'ownerId',
          )
          .include('teachers', (teachers) =>
            teachers
              .select('userId')
              .include('user', (user) =>
                user.select('name', 'email', 'avatarUrl'),
              )
              .orderBy([
                (teacher) => teacher.createdAt.asc(),
                (teacher) => teacher.id.asc(),
              ]),
          )
          .include('sections', (sections) =>
            sections
              .select('id', 'number')
              .orderBy((section) => section.number.asc()),
          ),
      )
      .first();
    // `classroom` is never null (`classroomId` is a required foreign key); the ORM types every N:1 include as nullable.
    const classroom = classroomTeacher?.classroom;
    if (!classroom) return this.getStudentView(userId, classroomId);
    const { teachers, ...fields } = classroom;
    return {
      ...fields,
      // `user` is never null either (`userId` is a required foreign key).
      classroomTeachers: teachers.map(({ userId, user }) => ({
        userId,
        ...user!,
      })),
    };
  }

  /**
   * The ClassroomTeachers and the Section teachers of the Student's own
   * Section, open or closed. 404 CLASSROOM_NOT_FOUND when the Classroom does
   * not exist or `userId` has no Enrollment in it.
   */
  async listTeachersForStudent(
    userId: ModelRow<'User'>['id'],
    classroomId: ModelRow<'Classroom'>['id'],
  ): Promise<StudentTeachersDto> {
    const enrollment = await this.prismaService.Enrollment.where({
      classroomId,
      userId,
    })
      .select('id')
      .include('classroom', (classroom) =>
        classroom.select('id').include('teachers', (teachers) =>
          teachers
            .select('id')
            .include('user', (user) => user.select('name', 'avatarUrl'))
            .orderBy([
              (teacher) => teacher.createdAt.asc(),
              (teacher) => teacher.id.asc(),
            ]),
        ),
      )
      .include('section', (section) =>
        section.select('id').include('teachers', (sectionTeachers) =>
          sectionTeachers
            .select('id')
            .include('classroomTeacher', (teacher) =>
              teacher
                .select('id')
                .include('user', (user) => user.select('name', 'avatarUrl')),
            )
            .orderBy([
              (sectionTeacher) => sectionTeacher.createdAt.asc(),
              (sectionTeacher) => sectionTeacher.id.asc(),
            ]),
        ),
      )
      .first();
    if (!enrollment) {
      throw new NotFoundException({
        code: API_ERROR_CODE.CLASSROOM_NOT_FOUND,
        message: 'Classroom not found',
      });
    }
    // Every `!` below is a required foreign key; the ORM types every N:1 include as nullable.
    return {
      classroomTeachers: enrollment.classroom!.teachers.map(
        ({ user }) => user!,
      ),
      sectionTeachers: enrollment.section!.teachers.map(
        ({ classroomTeacher }) => classroomTeacher!.user!,
      ),
    };
  }

  /**
   * Changes the fields sent and leaves the rest.
   * 400 GRADING_SETTINGS_INVALID when the settings, merged with the current ones, do not fit the grading mode.
   * 404 CLASSROOM_NOT_FOUND for anyone who is not one of its ClassroomTeachers.
   */
  async updateClassroom(
    userId: ModelRow<'User'>['id'],
    classroomId: ModelRow<'Classroom'>['id'],
    body: UpdateClassroomDto,
  ): Promise<void> {
    await db.transaction(async (tx) => {
      // Locked so a concurrent edit cannot change the settings between the check and the write.
      const current = await tx.orm.public.Classroom.where({ id: classroomId })
        .where((classroom) =>
          classroom.teachers.some((teacher) => teacher.userId.eq(userId)),
        )
        .select('gradingMode', 'optionalPoints', 'optionalTarget')
        .forNoKeyUpdate()
        .first();
      if (!current) {
        throw new NotFoundException({
          code: API_ERROR_CODE.CLASSROOM_NOT_FOUND,
          message: 'Classroom not found',
        });
      }
      // Defaults fill in only for `undefined` (left out), so `null` still clears.
      const {
        gradingMode = current.gradingMode,
        optionalPoints = current.optionalPoints,
        optionalTarget = current.optionalTarget,
      } = body;
      const problem = this.findGradingSettingsProblem({
        gradingMode,
        optionalPoints,
        optionalTarget,
      });
      if (problem) {
        throw new BadRequestException({
          code: API_ERROR_CODE.GRADING_SETTINGS_INVALID,
          message: problem,
        });
      }
      await tx.orm.public.Classroom.where({ id: classroomId }).update({
        ...body,
        courseCode: body.courseCode?.trim().toUpperCase(),
      });
    });
  }

  /**
   * Closes the Classroom at the server time. Closing a closed
   * one keeps its first closed time. 404 CLASSROOM_NOT_FOUND for anyone who is
   * not one of its ClassroomTeachers.
   */
  async closeClassroom(
    userId: ModelRow<'User'>['id'],
    classroomId: ModelRow<'Classroom'>['id'],
  ): Promise<void> {
    await db.transaction(async (tx) => {
      const classroomTeacher = await tx.orm.public.ClassroomTeacher.where({
        classroomId,
        userId,
      })
        .select('id')
        .first();
      if (!classroomTeacher) {
        throw new NotFoundException({
          code: API_ERROR_CODE.CLASSROOM_NOT_FOUND,
          message: 'Classroom not found',
        });
      }
      await tx.orm.public.Classroom.where({ id: classroomId })
        .where((classroom) => classroom.closedAt.isNull())
        .updateAndCount({ closedAt: this.clockService.now() });
    });
  }

  /**
   * Opens a closed Classroom again; an open one stays as it
   * is. 404 CLASSROOM_NOT_FOUND for anyone who is not one of its ClassroomTeachers.
   */
  async reopenClassroom(
    userId: ModelRow<'User'>['id'],
    classroomId: ModelRow<'Classroom'>['id'],
  ): Promise<void> {
    const reopenedCount = await this.prismaService.Classroom.where({
      id: classroomId,
    })
      .where((classroom) =>
        classroom.teachers.some((teacher) => teacher.userId.eq(userId)),
      )
      .updateAndCount({ closedAt: null });
    if (!reopenedCount) {
      throw new NotFoundException({
        code: API_ERROR_CODE.CLASSROOM_NOT_FOUND,
        message: 'Classroom not found',
      });
    }
  }

  /**
   * Deletes the Classroom; only its Classroom owner may. 403 FORBIDDEN for
   * another ClassroomTeacher, 404 CLASSROOM_NOT_FOUND for anyone else,
   * 409 CLASSROOM_NOT_EMPTY when it has Enrollments.
   */
  async deleteClassroom(
    userId: ModelRow<'User'>['id'],
    classroomId: ModelRow<'Classroom'>['id'],
  ): Promise<void> {
    await db.transaction(async (tx) => {
      const classroomTeacher = await tx.orm.public.ClassroomTeacher.where({
        classroomId,
        userId,
      })
        .select('id')
        .include('classroom', (classroom) => classroom.select('ownerId'))
        .first();
      if (!classroomTeacher) {
        throw new NotFoundException({
          code: API_ERROR_CODE.CLASSROOM_NOT_FOUND,
          message: 'Classroom not found',
        });
      }
      if (classroomTeacher.classroom?.ownerId !== userId) {
        throw new ForbiddenException({
          code: API_ERROR_CODE.FORBIDDEN,
          message: 'Only the Classroom owner may do this',
        });
      }
      try {
        const deletedCount = await tx.orm.public.Classroom.where({
          id: classroomId,
          ownerId: userId,
        }).deleteAndCount();
        // Another request deleted it, or handed it over, after the check.
        if (!deletedCount) {
          throw new NotFoundException({
            code: API_ERROR_CODE.CLASSROOM_NOT_FOUND,
            message: 'Classroom not found',
          });
        }
      } catch (error) {
        // The delete cascades to the Sections, so either foreign key may refuse it first.
        const isNotEmpty =
          isConstraintViolation(error, ENROLLMENT_CLASSROOM_FOREIGN_KEY) ||
          isConstraintViolation(error, ENROLLMENT_SECTION_FOREIGN_KEY);
        if (!isNotEmpty) throw error;
        throw new ConflictException({
          code: API_ERROR_CODE.CLASSROOM_NOT_EMPTY,
          message: 'The Classroom has Students',
        });
      }
    });
  }

  /**
   * One page of the Teachers whose email or Display name contains `searchInput`
   * and who are not ClassroomTeachers yet. Owner only: 403 FORBIDDEN for another
   * ClassroomTeacher, 404 CLASSROOM_NOT_FOUND for anyone else.
   */
  async searchTeacherCandidates(
    userId: ModelRow<'User'>['id'],
    classroomId: ModelRow<'Classroom'>['id'],
    { searchInput, page, pageSize }: SearchTeacherCandidatesDto,
  ): Promise<TeacherCandidatesPageDto> {
    const classroomTeacher = await this.prismaService.ClassroomTeacher.where({
      classroomId,
      userId,
    })
      .select('id')
      .include('classroom', (classroom) =>
        classroom
          .select('ownerId')
          .include('teachers', (teachers) => teachers.select('userId')),
      )
      .first();
    // `classroom` is never null (`classroomId` is a required foreign key); the ORM types every N:1 include as nullable.
    const classroom = classroomTeacher?.classroom;
    if (!classroom) {
      throw new NotFoundException({
        code: API_ERROR_CODE.CLASSROOM_NOT_FOUND,
        message: 'Classroom not found',
      });
    }
    if (classroom.ownerId !== userId) {
      throw new ForbiddenException({
        code: API_ERROR_CODE.FORBIDDEN,
        message: 'Only the Classroom owner may do this',
      });
    }
    const currentTeacherIds = classroom.teachers.map(
      (teacher) => teacher.userId,
    );
    // `%`, `_` and `\` are LIKE syntax; escaped, they match themselves.
    const pattern = `%${searchInput.replace(/[\\%_]/g, '\\$&')}%`;
    // Only a filter so far: nothing is sent to Postgres until `.all()` and `.aggregate()`.
    const candidatesQuery = this.prismaService.User.where({
      role: Role.TEACHER,
    })
      .where((user) => user.id.notIn(currentTeacherIds))
      .where((user, { fns }) =>
        fns.or(user.email.ilike(pattern), user.name.ilike(pattern)),
      );
    const [items, { total }] = await Promise.all([
      candidatesQuery
        .select('id', 'name', 'email', 'avatarUrl')
        .orderBy([(user) => user.name.asc(), (user) => user.id.asc()])
        .limit(pageSize)
        .offset((page - 1) * pageSize)
        .all(),
      candidatesQuery.aggregate((aggregate) => ({ total: aggregate.count() })),
    ]);
    return { items, page, pageSize, total };
  }

  /**
   * Makes a Teacher a ClassroomTeacher. Owner only: 403 FORBIDDEN for another
   * ClassroomTeacher, 404 CLASSROOM_NOT_FOUND for anyone else.
   * 422 NOT_A_TEACHER when the User is not a Teacher or does not exist.
   * 409 ALREADY_CLASSROOM_TEACHER when they already are one here.
   */
  async addClassroomTeacher(
    userId: ModelRow<'User'>['id'],
    classroomId: ModelRow<'Classroom'>['id'],
    addedUserId: ModelRow<'User'>['id'],
  ): Promise<void> {
    const classroomTeacher = await this.prismaService.ClassroomTeacher.where({
      classroomId,
      userId,
    })
      .select('id')
      .include('classroom', (classroom) => classroom.select('ownerId'))
      .first();
    if (!classroomTeacher) {
      throw new NotFoundException({
        code: API_ERROR_CODE.CLASSROOM_NOT_FOUND,
        message: 'Classroom not found',
      });
    }
    if (classroomTeacher.classroom?.ownerId !== userId) {
      throw new ForbiddenException({
        code: API_ERROR_CODE.FORBIDDEN,
        message: 'Only the Classroom owner may do this',
      });
    }
    const teacher = await this.prismaService.User.where({
      id: addedUserId,
      role: Role.TEACHER,
    })
      .select('id')
      .first();
    if (!teacher) {
      throw new UnprocessableEntityException({
        code: API_ERROR_CODE.NOT_A_TEACHER,
        message: 'Only a Teacher can be added',
      });
    }
    try {
      await this.prismaService.ClassroomTeacher.create({
        classroomId,
        userId: addedUserId,
      });
    } catch (error) {
      if (isConstraintViolation(error, CLASSROOM_TEACHER_UNIQUE_CONSTRAINT)) {
        throw new ConflictException({
          code: API_ERROR_CODE.ALREADY_CLASSROOM_TEACHER,
          message: 'Already a ClassroomTeacher of this Classroom',
        });
      }
      throw error;
    }
  }

  /**
   * Removes a ClassroomTeacher: anyone but the owner by the owner, or themselves.
   * 409 OWNER_CANNOT_BE_REMOVED when `removedUserId` is the owner, whoever asks.
   * 403 FORBIDDEN for a ClassroomTeacher removing another one, 404 CLASSROOM_NOT_FOUND for anyone else.
   * 422 NOT_A_CLASSROOM_TEACHER when there is no such ClassroomTeacher here.
   */
  async removeClassroomTeacher(
    userId: ModelRow<'User'>['id'],
    classroomId: ModelRow<'Classroom'>['id'],
    removedUserId: ModelRow<'User'>['id'],
  ): Promise<void> {
    await db.transaction(async (tx) => {
      // Locked so a concurrent hand-over cannot make the removed ClassroomTeacher the owner.
      const classroom = await tx.orm.public.Classroom.where({ id: classroomId })
        .where((classroom) =>
          classroom.teachers.some((teacher) => teacher.userId.eq(userId)),
        )
        .select('ownerId')
        .forNoKeyUpdate()
        .first();
      if (!classroom) {
        throw new NotFoundException({
          code: API_ERROR_CODE.CLASSROOM_NOT_FOUND,
          message: 'Classroom not found',
        });
      }
      if (removedUserId === classroom.ownerId) {
        throw new ConflictException({
          code: API_ERROR_CODE.OWNER_CANNOT_BE_REMOVED,
          message: 'The Classroom owner cannot be removed or leave',
        });
      }
      if (userId !== classroom.ownerId && userId !== removedUserId) {
        throw new ForbiddenException({
          code: API_ERROR_CODE.FORBIDDEN,
          message: 'Only the Classroom owner may do this',
        });
      }
      const removedCount = await tx.orm.public.ClassroomTeacher.where({
        classroomId,
        userId: removedUserId,
      }).deleteAndCount();
      if (!removedCount) {
        throw new UnprocessableEntityException({
          code: API_ERROR_CODE.NOT_A_CLASSROOM_TEACHER,
          message: 'Not a ClassroomTeacher of this Classroom',
        });
      }
    });
  }

  /**
   * Makes another ClassroomTeacher the Classroom owner; the previous owner
   * stays a ClassroomTeacher and the recorded creator does not change.
   * Owner only: 403 FORBIDDEN for another ClassroomTeacher, 404 CLASSROOM_NOT_FOUND for anyone else.
   * 422 NOT_A_CLASSROOM_TEACHER when the new owner is not a ClassroomTeacher here.
   */
  async transferOwner(
    userId: ModelRow<'User'>['id'],
    classroomId: ModelRow<'Classroom'>['id'],
    newOwnerId: ModelRow<'User'>['id'],
  ): Promise<void> {
    await db.transaction(async (tx) => {
      const classroomTeacher = await tx.orm.public.ClassroomTeacher.where({
        classroomId,
        userId,
      })
        .select('id')
        .include('classroom', (classroom) => classroom.select('ownerId'))
        .first();
      if (!classroomTeacher) {
        throw new NotFoundException({
          code: API_ERROR_CODE.CLASSROOM_NOT_FOUND,
          message: 'Classroom not found',
        });
      }
      if (classroomTeacher.classroom?.ownerId !== userId) {
        throw new ForbiddenException({
          code: API_ERROR_CODE.FORBIDDEN,
          message: 'Only the Classroom owner may do this',
        });
      }
      // Locked so the new owner cannot be removed between their check and the write.
      const lockedClassroom = await tx.orm.public.Classroom.where({
        id: classroomId,
        ownerId: userId,
      })
        .select('id')
        .forNoKeyUpdate()
        .first();
      // Another request deleted it, or handed it over, after the check.
      if (!lockedClassroom) {
        throw new NotFoundException({
          code: API_ERROR_CODE.CLASSROOM_NOT_FOUND,
          message: 'Classroom not found',
        });
      }
      const newOwner = await tx.orm.public.ClassroomTeacher.where({
        classroomId,
        userId: newOwnerId,
      })
        .select('id')
        .first();
      if (!newOwner) {
        throw new UnprocessableEntityException({
          code: API_ERROR_CODE.NOT_A_CLASSROOM_TEACHER,
          message: 'Not a ClassroomTeacher of this Classroom',
        });
      }
      await tx.orm.public.Classroom.where({
        id: classroomId,
        ownerId: userId,
      }).update({ ownerId: newOwnerId });
    });
  }

  /** One page of the Classrooms where the User is a ClassroomTeacher. */
  private async listTaughtClassrooms(
    userId: ModelRow<'User'>['id'],
    { sort, order, page, pageSize, includeClosed }: ListMyClassroomsDto,
  ): Promise<MyClassroomsPageDto> {
    // Only a filter so far: nothing is sent to Postgres until `.all()` and `.aggregate()`.
    const teachersQuery = this.prismaService.ClassroomTeacher.where(
      (classroomTeacher, { fns }) => {
        const conditions = [classroomTeacher.userId.eq(userId)];
        if (!includeClosed) {
          conditions.push(
            classroomTeacher.classroom.some(({ closedAt }) =>
              closedAt.isNull(),
            ),
          );
        }
        return fns.and(...conditions);
      },
    );
    const [classroomTeachers, { total }] = await Promise.all([
      teachersQuery
        .select('createdAt')
        .include('classroom', (classroom) =>
          classroom.select(
            'id',
            'courseCode',
            'name',
            'academicYear',
            'semester',
            'language',
            'closedAt',
          ),
        )
        .orderBy(this.buildMyClassroomsOrder(sort, order))
        .limit(pageSize)
        .offset((page - 1) * pageSize)
        .all(),
      teachersQuery.aggregate((aggregate) => ({ total: aggregate.count() })),
    ]);
    // `classroom` is never null: `classroomId` is a required foreign key.
    const items = classroomTeachers.map(({ createdAt, classroom }) => ({
      ...classroom!,
      joinedAt: createdAt,
    }));
    return { items, page, pageSize, total };
  }

  /** One page of the Classrooms where the User has an Enrollment. */
  private async listEnrolledClassrooms(
    userId: ModelRow<'User'>['id'],
    { sort, order, page, pageSize, includeClosed }: ListMyClassroomsDto,
  ): Promise<MyClassroomsPageDto> {
    // Only a filter so far: nothing is sent to Postgres until `.all()` and `.aggregate()`.
    const enrollmentsQuery = this.prismaService.Enrollment.where(
      (enrollment, { fns }) => {
        const conditions = [enrollment.userId.eq(userId)];
        if (!includeClosed) {
          conditions.push(
            enrollment.classroom.some(({ closedAt }) => closedAt.isNull()),
          );
        }
        return fns.and(...conditions);
      },
    );
    const [enrollments, { total }] = await Promise.all([
      enrollmentsQuery
        .select('createdAt')
        .include('classroom', (classroom) =>
          classroom.select(
            'id',
            'courseCode',
            'name',
            'academicYear',
            'semester',
            'language',
            'closedAt',
          ),
        )
        .include('section', (section) => section.select('number'))
        .orderBy(this.buildMyClassroomsOrder(sort, order))
        .limit(pageSize)
        .offset((page - 1) * pageSize)
        .all(),
      enrollmentsQuery.aggregate((aggregate) => ({ total: aggregate.count() })),
    ]);
    // `classroom` and `section` are never null: both are required foreign keys.
    const items = enrollments.map(({ createdAt, classroom, section }) => ({
      ...classroom!,
      joinedAt: createdAt,
      sectionNumber: section!.number,
    }));
    return { items, page, pageSize, total };
  }

  /** The `orderBy` of My Classrooms; ties go by Classroom id, in the same order. */
  private buildMyClassroomsOrder(
    sort: ListMyClassroomsDto['sort'],
    order: ListMyClassroomsDto['order'],
  ): MembershipOrder {
    const orders: Readonly<
      Record<ListMyClassroomsDto['sort'], MembershipOrder>
    > = {
      term: [
        ({ classroom }) => classroom.academicYear[order](),
        // Stored as text: FIRST, SECOND, SUMMER happen to be in alphabetical order.
        ({ classroom }) => classroom.semester[order](),
      ],
      courseCode: [({ classroom }) => classroom.courseCode[order]()],
      name: [({ classroom }) => classroom.name[order]()],
      joinedAt: [({ createdAt }) => createdAt[order]()],
    };
    return [...orders[sort], ({ classroomId }) => classroomId[order]()];
  }

  /**
   * The Classroom as an enrolled Student sees it. 404 CLASSROOM_NOT_FOUND when
   * it does not exist or `userId` has no Enrollment in it.
   */
  private async getStudentView(
    userId: ModelRow<'User'>['id'],
    classroomId: ModelRow<'Classroom'>['id'],
  ): Promise<StudentViewDto> {
    const enrollment = await this.prismaService.Enrollment.where({
      classroomId,
      userId,
    })
      .select('id')
      .include('classroom', (classroom) =>
        classroom.select(
          'id',
          'courseCode',
          'name',
          'description',
          'academicYear',
          'semester',
          'language',
          'closedAt',
        ),
      )
      .include('section', (section) => section.select('number'))
      .first();
    if (!enrollment) {
      throw new NotFoundException({
        code: API_ERROR_CODE.CLASSROOM_NOT_FOUND,
        message: 'Classroom not found',
      });
    }
    // Both `!` are required foreign keys; the ORM types every N:1 include as nullable.
    return {
      ...enrollment.classroom!,
      sectionNumber: enrollment.section!.number,
    };
  }

  /**
   * Why the grading settings break their grading mode's rule, or null when
   * they fit. All-mandatory takes no Optional points and no Optional target;
   * the other two modes need both. Each amount's own range is the DTO's job.
   */
  private findGradingSettingsProblem({
    gradingMode,
    optionalPoints,
    optionalTarget,
  }: Pick<
    ModelRow<'Classroom'>,
    'gradingMode' | 'optionalPoints' | 'optionalTarget'
  >): string | null {
    const hasOptionalPoints = optionalPoints !== null;
    const hasOptionalTarget = optionalTarget !== null;
    if (gradingMode === GradingMode.ALL_MANDATORY) {
      if (!hasOptionalPoints && !hasOptionalTarget) return null;
      return 'All-mandatory takes no Optional points and no Optional target';
    }
    if (hasOptionalPoints && hasOptionalTarget) return null;
    return `${gradingMode} needs Optional points and an Optional target`;
  }
}
