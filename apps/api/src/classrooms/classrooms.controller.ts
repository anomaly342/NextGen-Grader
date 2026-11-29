import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import { AUTH_ERROR_CODE } from '@repo/lib/auth/error-codes';
import { Role } from '@repo/prisma';
import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { Roles } from '@/common/decorators/roles.decorator';
import { errorSchema } from '@/common/swagger/swagger.util';
import type { SessionUser } from '@/sessions/interfaces/session-user.interface';
import { ClassroomsService } from './classrooms.service';
import { ClassroomTeacherViewDto } from './dto/classroom-teacher-view.dto';
import { CreateClassroomDto } from './dto/create-classroom.dto';
import { CreatedClassroomDto } from './dto/created-classroom.dto';

/** Classrooms: create and open. Every route needs a signed-in User who finished Credential setup. */
@ApiTags('Classrooms')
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
export class ClassroomsController {
  constructor(private readonly classroomsService: ClassroomsService) {}

  /** A Teacher creates a Classroom and becomes its owner and first ClassroomTeacher. */
  @Post()
  @Roles([Role.TEACHER])
  @ApiOperation({
    summary: 'Create a Classroom',
    description:
      'Teachers only. The caller becomes the Classroom owner and its first ClassroomTeacher. ' +
      'Left-out fields default to C++17, All-mandatory and 15 Mandatory points. ' +
      'All-mandatory refuses `optionalPoints` and `optionalTarget`; the other modes require both, above 0. ' +
      'Several Classrooms may share a course code and term.',
  })
  @ApiCreatedResponse({ type: CreatedClassroomDto })
  @ApiResponse({
    status: 400,
    description:
      'Body fails validation, or `GRADING_SETTINGS_INVALID` when the settings do not fit the grading mode.',
    schema: errorSchema(API_ERROR_CODE.GRADING_SETTINGS_INVALID),
  })
  createClassroom(
    @CurrentUser() sessionUser: SessionUser,
    @Body() body: CreateClassroomDto,
  ): Promise<CreatedClassroomDto> {
    return this.classroomsService.createClassroom(sessionUser.id, body);
  }

  /** Opens a Classroom the caller belongs to. */
  @Get(':id')
  @Roles([Role.STUDENT, Role.TEACHER])
  @ApiOperation({
    summary: 'Open a Classroom',
    description:
      'For a ClassroomTeacher: every field and the ClassroomTeachers, the owner marked. ' +
      'Anyone else gets the same 404 as for a Classroom that does not exist.',
  })
  @ApiOkResponse({ type: ClassroomTeacherViewDto })
  @ApiResponse({
    status: 404,
    description: 'No such Classroom, or the caller is not a member.',
    schema: errorSchema(API_ERROR_CODE.CLASSROOM_NOT_FOUND),
  })
  getClassroom(
    @CurrentUser() sessionUser: SessionUser,
    @Param('id', ParseIntPipe) classroomId: number,
  ): Promise<ClassroomTeacherViewDto> {
    return this.classroomsService.getClassroom(sessionUser.id, classroomId);
  }
}
