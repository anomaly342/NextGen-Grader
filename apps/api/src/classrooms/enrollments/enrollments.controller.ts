import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import { AUTH_ERROR_CODE } from '@repo/lib/auth/error-codes';
import { Role } from '@repo/prisma';
import { Body, Controller, Post } from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { Roles } from '@/common/decorators/roles.decorator';
import { errorSchema } from '@/common/swagger/swagger.util';
import type { SessionUser } from '@/sessions/interfaces/session-user.interface';
import { JoinClassroomDto } from './dto/join-classroom.dto';
import { JoinedClassroomDto } from './dto/joined-classroom.dto';
import { EnrollmentsService } from './enrollments.service';

/** Enrollments: join a Section with its Join code. Every route needs a signed-in User who finished Credential setup. */
@ApiTags('Enrollments')
@ApiResponse({
  status: 401,
  description: 'Not signed in (an Examinee session counts as not signed in).',
  schema: errorSchema(AUTH_ERROR_CODE.NOT_SIGNED_IN),
})
@ApiResponse({
  status: 403,
  description:
    '`CREDENTIAL_SETUP_REQUIRED` before Credential setup, or `FORBIDDEN` for a Role the route does not allow.',
  schema: errorSchema(API_ERROR_CODE.FORBIDDEN),
})
@Controller('classrooms')
export class EnrollmentsController {
  constructor(private readonly enrollmentsService: EnrollmentsService) {}

  /** A Student joins a Section with its Join code. */
  @Post('join')
  @Roles([Role.STUDENT])
  @ApiOperation({
    summary: 'Join with a Join code',
    description:
      'Students only. Enrolls the caller in the Section that has the Join code, at most one per Classroom.',
  })
  @ApiCreatedResponse({ type: JoinedClassroomDto })
  @ApiResponse({ status: 400, description: 'Body fails validation.' })
  @ApiResponse({
    status: 404,
    description: 'No Section has this Join code.',
    schema: errorSchema(API_ERROR_CODE.JOIN_CODE_INVALID),
  })
  @ApiResponse({
    status: 409,
    description:
      '`JOINING_CLOSED` when the Section is closed to joining, `CLASSROOM_CLOSED` when the Classroom is closed, or `ALREADY_ENROLLED` when the caller is already in a Section of that Classroom.',
    schema: errorSchema(API_ERROR_CODE.JOINING_CLOSED),
  })
  joinClassroom(
    @CurrentUser() sessionUser: SessionUser,
    @Body() { joinCode }: JoinClassroomDto,
  ): Promise<JoinedClassroomDto> {
    return this.enrollmentsService.joinClassroom(sessionUser.id, joinCode);
  }
}
