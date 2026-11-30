import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import type { ModelRow } from '@repo/prisma';
import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { isConstraintViolation } from '@/common/utils/is-constraint-violation.util';
import { PrismaService } from '@/prisma/prisma.service';
import type { JoinedClassroomDto } from './dto/joined-classroom.dto';
import {
  ENROLLMENT_CLASSROOM_FOREIGN_KEY,
  ENROLLMENT_SECTION_FOREIGN_KEY,
  ENROLLMENT_UNIQUE_CONSTRAINT,
} from './enrollments.constants';

/** The Enrollments of Students in the Sections of Classrooms. */
@Injectable()
export class EnrollmentsService {
  constructor(private readonly prismaService: PrismaService) {}

  /**
   * Enrolls the Student in the Section that has `typedJoinCode`, trimmed and in any case.
   * 404 JOIN_CODE_INVALID when no Section has it. 409 JOINING_CLOSED when the Section is closed
   * to joining, CLASSROOM_CLOSED when the Classroom is closed, or ALREADY_ENROLLED when the
   * Student is in a Section of that Classroom already.
   */
  async joinClassroom(
    userId: ModelRow<'User'>['id'],
    typedJoinCode: ModelRow<'Section'>['joinCode'],
  ): Promise<JoinedClassroomDto> {
    const section = await this.prismaService.Section.where({
      joinCode: typedJoinCode.trim().toUpperCase(),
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
}
