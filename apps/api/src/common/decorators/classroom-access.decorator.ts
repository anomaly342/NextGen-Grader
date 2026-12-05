import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common';
import { ApiResponse } from '@nestjs/swagger';
import { ClassroomAccessGuard } from '@/common/guards/classroom-access.guard';
import { errorSchema } from '@/common/swagger/swagger.util';
import { CLASSROOM_ACCESS_KEY } from './classroom-access.constants';
import type { ClassroomAccessOptions } from './interfaces/classroom-access-options.interface';

/**
 * Lets only callers in the Classroom of `:id` through, as ClassroomAccessGuard describes:
 * a Teacher who is one of its ClassroomTeachers (the Classroom owner with `ownerOnly`), or
 * a Student with an Enrollment in it, in the Section of `:sectionNumber` when the path has
 * one. Goes on the handler, under `@Roles`, and documents the 404 and 403 it adds.
 */
export const ClassroomAccess = (
  options: ClassroomAccessOptions = {},
): MethodDecorator => {
  const decorators = [
    SetMetadata(CLASSROOM_ACCESS_KEY, options),
    UseGuards(ClassroomAccessGuard),
    ApiResponse({
      status: 404,
      description:
        '`CLASSROOM_NOT_FOUND` when there is no such Classroom or the caller is not in it; ' +
        'on a Section route, `SECTION_NOT_FOUND` when the Classroom has no Section with that number.',
      schema: errorSchema(API_ERROR_CODE.CLASSROOM_NOT_FOUND),
    }),
  ];
  if (options.ownerOnly) {
    decorators.push(
      ApiResponse({
        status: 403,
        description:
          '`FORBIDDEN` for a Role the route does not allow or a ClassroomTeacher who is not the Classroom owner, ' +
          'or `CREDENTIAL_SETUP_REQUIRED` before Credential setup.',
        schema: errorSchema(API_ERROR_CODE.FORBIDDEN),
      }),
    );
  }
  return applyDecorators(...decorators);
};
