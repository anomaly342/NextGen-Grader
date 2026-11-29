import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import { db, GradingMode, type ModelRow } from '@repo/prisma';
import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DEFAULT_GRADING_MODE } from './classrooms.constants';
import { ClockService } from '@/clock/clock.service';
import { PrismaService } from '@/prisma/prisma.service';
import type { ClassroomTeacherViewDto } from './dto/classroom-teacher-view.dto';
import type { CreateClassroomDto } from './dto/create-classroom.dto';
import type { CreatedClassroomDto } from './dto/created-classroom.dto';
import type { UpdateClassroomDto } from './dto/update-classroom.dto';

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
   * The Classroom as a ClassroomTeacher sees it. 404 CLASSROOM_NOT_FOUND when
   * it does not exist or `userId` is not one of its ClassroomTeachers.
   */
  async getClassroom(
    userId: ModelRow<'User'>['id'],
    classroomId: ModelRow<'Classroom'>['id'],
  ): Promise<ClassroomTeacherViewDto> {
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
          ),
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
   * another ClassroomTeacher, 404 CLASSROOM_NOT_FOUND for anyone else.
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
    });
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
