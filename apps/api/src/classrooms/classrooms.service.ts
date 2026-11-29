import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import { db, GradingMode, type ModelRow } from '@repo/prisma';
import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { DEFAULT_GRADING_MODE } from './classrooms.constants';
import { PrismaService } from '@/prisma/prisma.service';
import type { ClassroomTeacherDto } from './dto/classroom-teacher.dto';
import type { ClassroomTeacherViewDto } from './dto/classroom-teacher-view.dto';
import type { CreateClassroomDto } from './dto/create-classroom.dto';
import type { CreatedClassroomDto } from './dto/created-classroom.dto';

/**
 * Classrooms and their ClassroomTeachers. Access is by membership: a caller
 * with no tie to a Classroom gets the same 404 as for one that does not exist.
 */
@Injectable()
export class ClassroomsService {
  constructor(private readonly prismaService: PrismaService) {}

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
    const { ownerId, teachers, ...fields } = classroom;
    return {
      ...fields,
      classroomTeachers: this.toClassroomTeachers(teachers, ownerId),
    };
  }

  /** The ClassroomTeacher rows as the API shows them, the Classroom owner marked. */
  private toClassroomTeachers(
    teachers: readonly {
      readonly userId: ModelRow<'ClassroomTeacher'>['userId'];
      readonly user: Pick<
        ModelRow<'User'>,
        'name' | 'email' | 'avatarUrl'
      > | null;
    }[],
    ownerId: ModelRow<'Classroom'>['ownerId'],
  ): ClassroomTeacherDto[] {
    // `user` is never null (`userId` is a required foreign key); the ORM types every N:1 include as nullable.
    return teachers.map(({ userId, user }) => ({
      userId,
      name: user!.name,
      email: user!.email,
      avatarUrl: user!.avatarUrl,
      isOwner: userId === ownerId,
    }));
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
