import { randomInt } from 'node:crypto';
import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import {
  JOIN_CODE_ALPHABET,
  JOIN_CODE_LENGTH,
} from '@repo/lib/classroom/join-code';
import { db, type ModelRow } from '@repo/prisma';
import {
  ConflictException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { isConstraintViolation } from '@/common/utils/is-constraint-violation.util';
import { PrismaService } from '@/prisma/prisma.service';
import type { SectionDto, UpdateSectionDto } from './dto';
import {
  JOIN_CODE_UNIQUE_CONSTRAINT,
  SECTION_NUMBER_UNIQUE_CONSTRAINT,
  SECTION_TEACHER_SECTION_FOREIGN_KEY,
  SECTION_TEACHER_TEACHER_FOREIGN_KEY,
  SECTION_WRITE_MAX_ATTEMPTS,
} from './sections.constants';

/**
 * The Sections of a Classroom, their Join codes and Section teachers, open or closed. Who
 * may call each method is checked before it runs, by `@ClassroomAccess` on the route.
 */
@Injectable()
export class SectionsService {
  constructor(private readonly prismaService: PrismaService) {}

  /**
   * Creates a Section numbered one above the highest existing number, with a
   * fresh Join code. 404 CLASSROOM_NOT_FOUND when another request deleted the
   * Classroom after the access check.
   */
  async createSection(
    classroomId: ModelRow<'Classroom'>['id'],
  ): Promise<SectionDto> {
    for (let attempt = 0; attempt < SECTION_WRITE_MAX_ATTEMPTS; attempt++) {
      const classroom = await this.prismaService.Classroom.where({
        id: classroomId,
      })
        .select('id')
        .include('sections', (sections) => sections.max('number'))
        .first();
      if (!classroom) {
        throw new NotFoundException({
          code: API_ERROR_CODE.CLASSROOM_NOT_FOUND,
          message: 'Classroom not found',
        });
      }
      const highestNumber = classroom.sections ?? 0;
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
   * The Sections of a Classroom by number, as a ClassroomTeacher sees them, each with
   * its Section teachers in the order they were added. With `sectionNumber`, only that Section.
   */
  async listSections(
    classroomId: ModelRow<'Classroom'>['id'],
    sectionNumber?: ModelRow<'Section'>['number'],
  ): Promise<SectionDto[]> {
    const sections = await this.prismaService.Section.where(
      (section, { fns }) => {
        const conditions = [section.classroomId.eq(classroomId)];
        if (sectionNumber !== undefined) {
          conditions.push(section.number.eq(sectionNumber));
        }
        return fns.and(...conditions);
      },
    )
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
      .orderBy((section) => section.number.asc())
      .all();
    return sections.map(
      ({ teachers, enrollments: studentCount, ...fields }) => ({
        ...fields,
        studentCount,
        // Neither `classroomTeacher` nor `user` is ever null: both foreign keys are required.
        sectionTeachers: teachers.map(({ classroomTeacher }) => ({
          userId: classroomTeacher!.userId,
          ...classroomTeacher!.user!,
        })),
      }),
    );
  }

  /**
   * One Section as a ClassroomTeacher sees it, with its Section teachers in the order they were added.
   * 404 SECTION_NOT_FOUND when another request removed it after the access check.
   */
  async getSection(
    classroomId: ModelRow<'Classroom'>['id'],
    sectionNumber: ModelRow<'Section'>['number'],
  ): Promise<SectionDto> {
    const section = (await this.listSections(classroomId, sectionNumber)).at(0);
    if (!section) {
      throw new NotFoundException({
        code: API_ERROR_CODE.SECTION_NOT_FOUND,
        message: 'Section not found',
      });
    }
    return section;
  }

  /**
   * Closes or reopens joining for one Section.
   * 404 SECTION_NOT_FOUND when another request removed it after the access check.
   */
  async updateSection(
    classroomId: ModelRow<'Classroom'>['id'],
    sectionNumber: ModelRow<'Section'>['number'],
    { joiningOpen }: UpdateSectionDto,
  ): Promise<void> {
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
   * 404 SECTION_NOT_FOUND when another request removed it after the access check.
   */
  async regenerateJoinCode(
    classroomId: ModelRow<'Classroom'>['id'],
    sectionNumber: ModelRow<'Section'>['number'],
  ): Promise<void> {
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
   * 404 SECTION_NOT_FOUND when another request removed the Section after the access check.
   * 422 NOT_A_CLASSROOM_TEACHER when the added User is not a ClassroomTeacher.
   */
  async addSectionTeacher(
    classroomId: ModelRow<'Classroom'>['id'],
    sectionNumber: ModelRow<'Section'>['number'],
    addedUserId: ModelRow<'User'>['id'],
  ): Promise<void> {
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
   * 404 SECTION_NOT_FOUND when another request removed the Section after the access check.
   * 422 NOT_A_CLASSROOM_TEACHER when the removed User is not a ClassroomTeacher.
   */
  async removeSectionTeacher(
    classroomId: ModelRow<'Classroom'>['id'],
    sectionNumber: ModelRow<'Section'>['number'],
    removedUserId: ModelRow<'User'>['id'],
  ): Promise<void> {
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
   * 404 SECTION_NOT_FOUND when another request removed it after the access check.
   * 409 SECTION_NOT_EMPTY when it has Enrollments.
   */
  async deleteSection(
    classroomId: ModelRow<'Classroom'>['id'],
    sectionNumber: ModelRow<'Section'>['number'],
  ): Promise<void> {
    await db.transaction(async (tx) => {
      // `forUpdate`, unlike `forNoKeyUpdate`, also waits for the Students joining or being moved here and holds
      // back new ones: deleting the Section would erase their Enrollments.
      const section = await tx.orm.public.Section.where({
        classroomId,
        number: sectionNumber,
      })
        .select('id')
        .forUpdate()
        .first();
      if (!section) {
        throw new NotFoundException({
          code: API_ERROR_CODE.SECTION_NOT_FOUND,
          message: 'Section not found',
        });
      }
      const enrollment = await tx.orm.public.Enrollment.where({
        sectionId: section.id,
      })
        .select('id')
        .first();
      if (enrollment) {
        throw new ConflictException({
          code: API_ERROR_CODE.SECTION_NOT_EMPTY,
          message: 'The Section has Students',
        });
      }
      await tx.orm.public.Section.where({ id: section.id }).deleteAndCount();
    });
  }

  /** A random Join code. It may already be used: callers write it under the unique constraint and retry. */
  private generateJoinCode(): string {
    return Array.from({ length: JOIN_CODE_LENGTH }, () =>
      JOIN_CODE_ALPHABET.charAt(randomInt(JOIN_CODE_ALPHABET.length)),
    ).join('');
  }
}
