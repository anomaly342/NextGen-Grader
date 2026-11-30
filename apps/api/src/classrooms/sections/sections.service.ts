import { randomInt } from 'node:crypto';
import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import type { ModelRow } from '@repo/prisma';
import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { ENROLLMENT_SECTION_FOREIGN_KEY } from '@/classrooms/enrollments/enrollments.constants';
import { isConstraintViolation } from '@/common/utils/is-constraint-violation.util';
import { PrismaService } from '@/prisma/prisma.service';
import type { SectionDto } from './dto/section.dto';
import type { UpdateSectionDto } from './dto/update-section.dto';
import {
  JOIN_CODE_ALPHABET,
  JOIN_CODE_LENGTH,
  JOIN_CODE_UNIQUE_CONSTRAINT,
  SECTION_NUMBER_UNIQUE_CONSTRAINT,
  SECTION_TEACHER_SECTION_FOREIGN_KEY,
  SECTION_TEACHER_TEACHER_FOREIGN_KEY,
  SECTION_WRITE_MAX_ATTEMPTS,
} from './sections.constants';

/**
 * The Sections of a Classroom, their Join codes and Section teachers, open or closed. Every
 * action is for its ClassroomTeachers; anyone else gets 404 CLASSROOM_NOT_FOUND.
 */
@Injectable()
export class SectionsService {
  constructor(private readonly prismaService: PrismaService) {}

  /**
   * Creates a Section numbered one above the highest existing number, with a
   * fresh Join code. 404 CLASSROOM_NOT_FOUND for anyone who is not one of the
   * Classroom's ClassroomTeachers.
   */
  async createSection(
    userId: ModelRow<'User'>['id'],
    classroomId: ModelRow<'Classroom'>['id'],
  ): Promise<SectionDto> {
    for (let attempt = 0; attempt < SECTION_WRITE_MAX_ATTEMPTS; attempt++) {
      const classroomTeacher = await this.prismaService.ClassroomTeacher.where({
        classroomId,
        userId,
      })
        .select('id')
        .include('classroom', (classroom) =>
          classroom
            .select('id')
            .include('sections', (sections) => sections.max('number')),
        )
        .first();
      if (!classroomTeacher) {
        throw new NotFoundException({
          code: API_ERROR_CODE.CLASSROOM_NOT_FOUND,
          message: 'Classroom not found',
        });
      }
      const highestNumber = classroomTeacher.classroom?.sections ?? 0;
      try {
        const section = await this.prismaService.Section.select(
          'id',
          'number',
          'joinCode',
          'joiningOpen',
        ).create({
          classroomId,
          number: highestNumber + 1,
          joinCode: this.generateJoinCode(),
        });
        return { ...section, studentCount: 0, sectionTeachers: [] };
      } catch (error) {
        // Another request took the number or the code: try again with new ones.
        const isTaken =
          isConstraintViolation(error, SECTION_NUMBER_UNIQUE_CONSTRAINT) ||
          isConstraintViolation(error, JOIN_CODE_UNIQUE_CONSTRAINT);
        if (!isTaken) throw error;
      }
    }
    throw new InternalServerErrorException(
      'No free Section number and Join code found',
    );
  }

  /**
   * One Section as a ClassroomTeacher sees it, with its Section teachers in the order they were added.
   * 404 CLASSROOM_NOT_FOUND for anyone who is not one of the Classroom's ClassroomTeachers.
   * 404 SECTION_NOT_FOUND when the Classroom has no Section with that number.
   */
  async getSection(
    userId: ModelRow<'User'>['id'],
    classroomId: ModelRow<'Classroom'>['id'],
    sectionNumber: ModelRow<'Section'>['number'],
  ): Promise<SectionDto> {
    const viewer = await this.prismaService.ClassroomTeacher.where({
      classroomId,
      userId,
    })
      .select('id')
      .first();
    if (!viewer) {
      throw new NotFoundException({
        code: API_ERROR_CODE.CLASSROOM_NOT_FOUND,
        message: 'Classroom not found',
      });
    }
    const section = await this.prismaService.Section.where({
      classroomId,
      number: sectionNumber,
    })
      .select('id', 'number', 'joinCode', 'joiningOpen')
      .include('teachers', (sectionTeachers) =>
        sectionTeachers
          .select('id')
          .include('classroomTeacher', (teacher) =>
            teacher
              .select('userId')
              .include('user', (user) =>
                user.select('name', 'email', 'avatarUrl'),
              ),
          )
          .orderBy([
            (sectionTeacher) => sectionTeacher.createdAt.asc(),
            (sectionTeacher) => sectionTeacher.id.asc(),
          ]),
      )
      .include('enrollments', (enrollments) => enrollments.count())
      .first();
    if (!section) {
      throw new NotFoundException({
        code: API_ERROR_CODE.SECTION_NOT_FOUND,
        message: 'Section not found',
      });
    }
    const { teachers, enrollments: studentCount, ...fields } = section;
    return {
      ...fields,
      studentCount,
      // Neither `classroomTeacher` nor `user` is ever null: both foreign keys are required.
      sectionTeachers: teachers.map(({ classroomTeacher }) => ({
        userId: classroomTeacher!.userId,
        ...classroomTeacher!.user!,
      })),
    };
  }

  /**
   * Closes or reopens joining for one Section.
   * 404 CLASSROOM_NOT_FOUND for anyone who is not one of the Classroom's ClassroomTeachers.
   * 404 SECTION_NOT_FOUND when the Classroom has no Section with that number.
   */
  async updateSection(
    userId: ModelRow<'User'>['id'],
    classroomId: ModelRow<'Classroom'>['id'],
    sectionNumber: ModelRow<'Section'>['number'],
    { joiningOpen }: UpdateSectionDto,
  ): Promise<void> {
    const classroomTeacher = await this.prismaService.ClassroomTeacher.where({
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
    const updatedCount = await this.prismaService.Section.where({
      classroomId,
      number: sectionNumber,
    }).updateAndCount({ joiningOpen });
    if (!updatedCount) {
      throw new NotFoundException({
        code: API_ERROR_CODE.SECTION_NOT_FOUND,
        message: 'Section not found',
      });
    }
  }

  /**
   * Gives a Section a fresh Join code; the old one stops working at once.
   * 404 CLASSROOM_NOT_FOUND for anyone who is not one of the Classroom's ClassroomTeachers.
   * 404 SECTION_NOT_FOUND when the Classroom has no Section with that number.
   */
  async regenerateJoinCode(
    userId: ModelRow<'User'>['id'],
    classroomId: ModelRow<'Classroom'>['id'],
    sectionNumber: ModelRow<'Section'>['number'],
  ): Promise<void> {
    const classroomTeacher = await this.prismaService.ClassroomTeacher.where({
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
    const section = await this.prismaService.Section.where({
      classroomId,
      number: sectionNumber,
    })
      .select('id', 'joinCode')
      .first();
    if (!section) {
      throw new NotFoundException({
        code: API_ERROR_CODE.SECTION_NOT_FOUND,
        message: 'Section not found',
      });
    }
    for (let attempt = 0; attempt < SECTION_WRITE_MAX_ATTEMPTS; attempt++) {
      const joinCode = this.generateJoinCode();
      // Writing the Section's own code back breaks no constraint, but it is not a new code.
      if (joinCode === section.joinCode) continue;
      try {
        const updatedCount = await this.prismaService.Section.where({
          id: section.id,
        }).updateAndCount({ joinCode });
        // Another request removed the Section after the check.
        if (!updatedCount) {
          throw new NotFoundException({
            code: API_ERROR_CODE.SECTION_NOT_FOUND,
            message: 'Section not found',
          });
        }
        return;
      } catch (error) {
        // The code belongs to another Section: try again with a new one.
        if (!isConstraintViolation(error, JOIN_CODE_UNIQUE_CONSTRAINT))
          throw error;
      }
    }
    throw new InternalServerErrorException('No free Join code found');
  }

  /**
   * Lists a ClassroomTeacher as a Section teacher of one Section, for display
   * only (ADR 0005). Adding someone already listed changes nothing.
   * 404 CLASSROOM_NOT_FOUND for anyone who is not one of the Classroom's ClassroomTeachers.
   * 404 SECTION_NOT_FOUND when the Classroom has no Section with that number.
   * 422 NOT_A_CLASSROOM_TEACHER when the added User is not one of them.
   */
  async addSectionTeacher(
    userId: ModelRow<'User'>['id'],
    classroomId: ModelRow<'Classroom'>['id'],
    sectionNumber: ModelRow<'Section'>['number'],
    addedUserId: ModelRow<'User'>['id'],
  ): Promise<void> {
    const classroomTeacher = await this.prismaService.ClassroomTeacher.where({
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
    const section = await this.prismaService.Section.where({
      classroomId,
      number: sectionNumber,
    })
      .select('id')
      .first();
    if (!section) {
      throw new NotFoundException({
        code: API_ERROR_CODE.SECTION_NOT_FOUND,
        message: 'Section not found',
      });
    }
    const addedTeacher = await this.prismaService.ClassroomTeacher.where({
      classroomId,
      userId: addedUserId,
    })
      .select('id')
      .first();
    if (!addedTeacher) {
      throw new UnprocessableEntityException({
        code: API_ERROR_CODE.NOT_A_CLASSROOM_TEACHER,
        message: 'Not a ClassroomTeacher of this Classroom',
      });
    }
    const pair = { sectionId: section.id, classroomTeacherId: addedTeacher.id };
    try {
      await this.prismaService.SectionTeacher.upsert({
        create: pair,
        update: {},
        conflictOn: pair,
      });
    } catch (error) {
      // Another request removed the Section or the ClassroomTeacher after the check.
      if (isConstraintViolation(error, SECTION_TEACHER_SECTION_FOREIGN_KEY)) {
        throw new NotFoundException({
          code: API_ERROR_CODE.SECTION_NOT_FOUND,
          message: 'Section not found',
        });
      }
      if (isConstraintViolation(error, SECTION_TEACHER_TEACHER_FOREIGN_KEY)) {
        throw new UnprocessableEntityException({
          code: API_ERROR_CODE.NOT_A_CLASSROOM_TEACHER,
          message: 'Not a ClassroomTeacher of this Classroom',
        });
      }
      throw error;
    }
  }

  /**
   * Takes a ClassroomTeacher off one Section's teacher list. Removing someone
   * who is not listed changes nothing.
   * 404 CLASSROOM_NOT_FOUND for anyone who is not one of the Classroom's ClassroomTeachers.
   * 404 SECTION_NOT_FOUND when the Classroom has no Section with that number.
   * 422 NOT_A_CLASSROOM_TEACHER when the removed User is not one of them.
   */
  async removeSectionTeacher(
    userId: ModelRow<'User'>['id'],
    classroomId: ModelRow<'Classroom'>['id'],
    sectionNumber: ModelRow<'Section'>['number'],
    removedUserId: ModelRow<'User'>['id'],
  ): Promise<void> {
    const classroomTeacher = await this.prismaService.ClassroomTeacher.where({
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
    const section = await this.prismaService.Section.where({
      classroomId,
      number: sectionNumber,
    })
      .select('id')
      .first();
    if (!section) {
      throw new NotFoundException({
        code: API_ERROR_CODE.SECTION_NOT_FOUND,
        message: 'Section not found',
      });
    }
    const removedTeacher = await this.prismaService.ClassroomTeacher.where({
      classroomId,
      userId: removedUserId,
    })
      .select('id')
      .first();
    if (!removedTeacher) {
      throw new UnprocessableEntityException({
        code: API_ERROR_CODE.NOT_A_CLASSROOM_TEACHER,
        message: 'Not a ClassroomTeacher of this Classroom',
      });
    }
    await this.prismaService.SectionTeacher.where({
      sectionId: section.id,
      classroomTeacherId: removedTeacher.id,
    }).deleteAndCount();
  }

  /**
   * Removes a Section; the other Section numbers do not change.
   * 404 CLASSROOM_NOT_FOUND for anyone who is not one of the Classroom's ClassroomTeachers.
   * 404 SECTION_NOT_FOUND when the Classroom has no Section with that number.
   * 409 SECTION_NOT_EMPTY when it has Enrollments.
   */
  async deleteSection(
    userId: ModelRow<'User'>['id'],
    classroomId: ModelRow<'Classroom'>['id'],
    sectionNumber: ModelRow<'Section'>['number'],
  ): Promise<void> {
    const classroomTeacher = await this.prismaService.ClassroomTeacher.where({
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
    try {
      const deletedCount = await this.prismaService.Section.where({
        classroomId,
        number: sectionNumber,
      }).deleteAndCount();
      if (!deletedCount) {
        throw new NotFoundException({
          code: API_ERROR_CODE.SECTION_NOT_FOUND,
          message: 'Section not found',
        });
      }
    } catch (error) {
      if (isConstraintViolation(error, ENROLLMENT_SECTION_FOREIGN_KEY)) {
        throw new ConflictException({
          code: API_ERROR_CODE.SECTION_NOT_EMPTY,
          message: 'The Section has Students',
        });
      }
      throw error;
    }
  }

  /** A random Join code. It may already be used: callers write it under the unique constraint and retry. */
  private generateJoinCode(): string {
    return Array.from({ length: JOIN_CODE_LENGTH }, () =>
      JOIN_CODE_ALPHABET.charAt(randomInt(JOIN_CODE_ALPHABET.length)),
    ).join('');
  }
}
