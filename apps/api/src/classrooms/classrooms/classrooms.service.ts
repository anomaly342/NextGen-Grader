import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import { getOptionalAmountError } from '@repo/lib/classroom/classroom-rules';
import {
  db,
  GradingMode,
  ProblemKind,
  Role,
  type ModelRow,
} from '@repo/prisma';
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
import { ClockService } from '@/clock/clock.service';
import { buildLikePattern } from '@/common/utils/build-like-pattern.util';
import { isConstraintViolation } from '@/common/utils/is-constraint-violation.util';
import { PrismaService } from '@/prisma/prisma.service';
import type { SessionUser } from '@/sessions/interfaces';
import type {
  ClassroomTeacherViewDto,
  CreateClassroomDto,
  CreatedClassroomDto,
  ListMyClassroomsDto,
  MyClassroomsPageDto,
  SearchTeacherCandidatesDto,
  StudentTeachersDto,
  StudentViewDto,
  TeacherCandidatesPageDto,
  UpdateClassroomDto,
} from './dto';
import type { MembershipOrder } from './interfaces';

/**
 * Classrooms and their ClassroomTeachers. Who may call each method is checked
 * before it runs, by `@ClassroomAccess` on the route.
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
    this.checkGradingSettings({
      gradingMode: body.gradingMode ?? DEFAULT_GRADING_MODE,
      optionalPoints: body.optionalPoints ?? null,
      optionalTarget: body.optionalTarget ?? null,
    });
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
   * The Classroom as its ClassroomTeachers see it, open or closed.
   * 404 CLASSROOM_NOT_FOUND when another request deleted it after the access check.
   */
  async getTeacherView(
    classroomId: ModelRow<'Classroom'>['id'],
  ): Promise<ClassroomTeacherViewDto> {
    const classroom = await this.prismaService.Classroom.where({
      id: classroomId,
    })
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
          .include('user', (user) => user.select('name', 'email', 'avatarUrl'))
          .orderBy([
            (teacher) => teacher.createdAt.asc(),
            (teacher) => teacher.id.asc(),
          ]),
      )
      .include('sections', (sections) =>
        sections
          .select('id', 'number')
          .orderBy((section) => section.number.asc()),
      )
      .first();
    if (!classroom) {
      throw new NotFoundException({
        code: API_ERROR_CODE.CLASSROOM_NOT_FOUND,
        message: 'Classroom not found',
      });
    }
    const { teachers, ...fields } = classroom;
    return {
      ...fields,
      // `user` is never null (`userId` is a required foreign key); the ORM types every N:1 include as nullable.
      classroomTeachers: teachers.map(({ userId, user }) => ({
        userId,
        ...user!,
      })),
    };
  }

  /**
   * The Classroom as its enrolled Student sees it, open or closed. 404 CLASSROOM_NOT_FOUND
   * when another request removed the Enrollment after the access check.
   */
  async getStudentView(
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
   * The ClassroomTeachers and the Section teachers of the Student's own
   * Section, open or closed. 404 CLASSROOM_NOT_FOUND when another request
   * removed the Enrollment after the access check.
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
   * 404 CLASSROOM_NOT_FOUND when another request deleted it after the access check.
   * 409 OPTIONAL_PROBLEMS_ASSIGNED when it becomes All-mandatory while any Section has an Optional assignment, opened or not.
   */
  async updateClassroom(
    classroomId: ModelRow<'Classroom'>['id'],
    body: UpdateClassroomDto,
  ): Promise<void> {
    await db.transaction(async (tx) => {
      // Locked so a concurrent edit cannot change the settings between the checks and the write.
      // Assigning a Problem as Optional must take the same lock.
      const current = await tx.orm.public.Classroom.where({ id: classroomId })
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
      this.checkGradingSettings({
        gradingMode,
        optionalPoints,
        optionalTarget,
      });
      if (
        gradingMode === GradingMode.ALL_MANDATORY &&
        current.gradingMode !== GradingMode.ALL_MANDATORY
      ) {
        const { optionalAssignmentCount } =
          await tx.orm.public.SectionProblem.where({
            classroomId,
            problemKind: ProblemKind.OPTIONAL,
          }).aggregate((aggregate) => ({
            optionalAssignmentCount: aggregate.count(),
          }));
        if (optionalAssignmentCount) {
          throw new ConflictException({
            code: API_ERROR_CODE.OPTIONAL_PROBLEMS_ASSIGNED,
            message: 'The Classroom has Optional Problems assigned',
            optionalAssignmentCount,
          });
        }
      }
      await tx.orm.public.Classroom.where({ id: classroomId }).update({
        ...body,
        courseCode: body.courseCode?.trim().toUpperCase(),
      });
    });
  }

  /**
   * Closes the Classroom at the server time. Closing a closed
   * one keeps its first closed time.
   * 404 CLASSROOM_NOT_FOUND when another request deleted it after the access check.
   */
  async closeClassroom(
    classroomId: ModelRow<'Classroom'>['id'],
  ): Promise<void> {
    const closedCount = await this.prismaService.Classroom.where({
      id: classroomId,
    })
      .where((classroom) => classroom.closedAt.isNull())
      .updateAndCount({ closedAt: this.clockService.now() });
    if (closedCount) {
      return;
    }
    // No row updated: the Classroom was closed already, or deleted after the check.
    const classroom = await this.prismaService.Classroom.where({
      id: classroomId,
    })
      .select('id')
      .first();
    if (!classroom) {
      throw new NotFoundException({
        code: API_ERROR_CODE.CLASSROOM_NOT_FOUND,
        message: 'Classroom not found',
      });
    }
  }

  /**
   * Opens a closed Classroom again; an open one stays as it is.
   * 404 CLASSROOM_NOT_FOUND when another request deleted it after the access check.
   */
  async reopenClassroom(
    classroomId: ModelRow<'Classroom'>['id'],
  ): Promise<void> {
    const reopenedCount = await this.prismaService.Classroom.where({
      id: classroomId,
    }).updateAndCount({ closedAt: null });
    if (!reopenedCount) {
      throw new NotFoundException({
        code: API_ERROR_CODE.CLASSROOM_NOT_FOUND,
        message: 'Classroom not found',
      });
    }
  }

  /**
   * Deletes the Classroom `userId` owns with everything in it, open or closed (ADR 0010).
   * 404 CLASSROOM_NOT_FOUND when another request deleted it, or handed it over, after the access check.
   */
  async deleteClassroom(
    userId: ModelRow<'User'>['id'],
    classroomId: ModelRow<'Classroom'>['id'],
  ): Promise<void> {
    await db.transaction(async (tx) => {
      const ownClassroom = tx.orm.public.Classroom.where({
        id: classroomId,
        ownerId: userId,
      });
      // `forUpdate` on the Classroom and its Problems, unlike `forNoKeyUpdate`, also waits for the Enrollments
      // and Submissions being saved and holds back new ones, which then fail on their foreign key.
      const lockedClassroom = await ownClassroom
        .select('id')
        .forUpdate()
        .first();
      if (!lockedClassroom) {
        throw new NotFoundException({
          code: API_ERROR_CODE.CLASSROOM_NOT_FOUND,
          message: 'Classroom not found',
        });
      }
      const problems = await tx.orm.public.Problem.where({ classroomId })
        .select('id')
        .orderBy((problem) => problem.id.asc())
        .forUpdate()
        .all();
      // In the order in which moving and removing Students lock them, so that the requests wait for each other
      // instead of deadlocking.
      await tx.orm.public.Enrollment.where({ classroomId })
        .select('id')
        .orderBy((enrollment) => enrollment.id.asc())
        .forNoKeyUpdate()
        .all();
      // Submissions do not cascade, so that no other delete erases a Student's work; everything else does.
      await tx.orm.public.Submission.where(({ problemId }) =>
        problemId.in(problems.map(({ id }) => id)),
      ).deleteAndCount();
      await ownClassroom.deleteAndCount();
    });
  }

  /**
   * One page of the Teachers whose email or Display name contains `searchInput`
   * and who are not ClassroomTeachers of the Classroom yet.
   */
  async searchTeacherCandidates(
    classroomId: ModelRow<'Classroom'>['id'],
    { searchInput, page, pageSize }: SearchTeacherCandidatesDto,
  ): Promise<TeacherCandidatesPageDto> {
    const currentTeachers = await this.prismaService.ClassroomTeacher.where({
      classroomId,
    })
      .select('userId')
      .all();
    const currentTeacherIds = currentTeachers.map((teacher) => teacher.userId);
    const pattern = buildLikePattern(searchInput);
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
   * Makes a Teacher a ClassroomTeacher.
   * 422 NOT_A_TEACHER when the User is not a Teacher or does not exist.
   * 409 ALREADY_CLASSROOM_TEACHER when they already are one here.
   */
  async addClassroomTeacher(
    classroomId: ModelRow<'Classroom'>['id'],
    addedUserId: ModelRow<'User'>['id'],
  ): Promise<void> {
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
   * 403 FORBIDDEN for a ClassroomTeacher removing another one.
   * 404 CLASSROOM_NOT_FOUND when another request deleted the Classroom after the access check.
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
   * 404 CLASSROOM_NOT_FOUND when another request deleted it, or handed it over, after the access check.
   * 422 NOT_A_CLASSROOM_TEACHER when the new owner is not a ClassroomTeacher here.
   */
  async transferOwner(
    userId: ModelRow<'User'>['id'],
    classroomId: ModelRow<'Classroom'>['id'],
    newOwnerId: ModelRow<'User'>['id'],
  ): Promise<void> {
    await db.transaction(async (tx) => {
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

  /** Throws 400 GRADING_SETTINGS_INVALID when the settings do not fit the grading mode. */
  private checkGradingSettings({
    gradingMode,
    optionalPoints,
    optionalTarget,
  }: Pick<
    ModelRow<'Classroom'>,
    'gradingMode' | 'optionalPoints' | 'optionalTarget'
  >): void {
    const message =
      getOptionalAmountError(optionalPoints, gradingMode, 'Optional points') ??
      getOptionalAmountError(optionalTarget, gradingMode, 'Optional target');
    if (message) {
      throw new BadRequestException({
        code: API_ERROR_CODE.GRADING_SETTINGS_INVALID,
        message,
      });
    }
  }
}
