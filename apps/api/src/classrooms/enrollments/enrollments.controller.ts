import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import { AUTH_ERROR_CODE } from '@repo/lib/auth/error-codes';
import { Role } from '@repo/prisma';
import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { PageQueryDto } from '@/classrooms/classrooms/dto';
import { ClassroomAccess } from '@/common/decorators/classroom-access.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { Roles } from '@/common/decorators/roles.decorator';
import { ParsePositiveIntPipe } from '@/common/pipes/parse-positive-int.pipe';
import { errorSchema } from '@/common/swagger/swagger.util';
import type { SessionUser } from '@/sessions/interfaces';
import {
  ClassmatesPageDto,
  ClassroomStudentsPageDto,
  JoinClassroomDto,
  JoinedClassroomDto,
  ListClassroomStudentsDto,
  MoveStudentsDto,
  MySectionDto,
  RemoveStudentsDto,
} from './dto';
import { EnrollmentsService } from './enrollments.service';

/** Enrollments: join a Section with its Join code, and list, move and remove Students. Every route needs a signed-in User who finished Credential setup. */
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

  /** A Student finds out which Section of the Classroom they are in. */
  @Get(':id/my-section')
  @Roles([Role.STUDENT])
  @ClassroomAccess()
  @ApiOperation({
    summary: 'Get my Section number',
    description:
      'Students only, open or closed. The number of the Section the caller is enrolled in; nothing else.',
  })
  @ApiOkResponse({ type: MySectionDto })
  getMySection(
    @CurrentUser() sessionUser: SessionUser,
    @Param('id', ParsePositiveIntPipe) classroomId: number,
  ): Promise<MySectionDto> {
    return this.enrollmentsService.getMySection(sessionUser.id, classroomId);
  }

  /** A ClassroomTeacher lists the Students of the Classroom, or the ones a search or a Section gives. */
  @Get(':id/students')
  @Roles([Role.TEACHER])
  @ClassroomAccess()
  @ApiOperation({
    summary: 'List the Students',
    description:
      'ClassroomTeachers only, open or closed. Every Student without a filter; `searchInput` and `sectionNumber` combine, ' +
      'and `total` counts the filtered list. Sorted by Section number, then Display name.',
  })
  @ApiOkResponse({ type: ClassroomStudentsPageDto })
  @ApiResponse({ status: 400, description: 'Query fails validation.' })
  listClassroomStudents(
    @Param('id', ParsePositiveIntPipe) classroomId: number,
    @Query() query: ListClassroomStudentsDto,
  ): Promise<ClassroomStudentsPageDto> {
    return this.enrollmentsService.listClassroomStudents(classroomId, query);
  }

  /** A Student lists the Students of their own Section. */
  @Get(':id/sections/:sectionNumber/students')
  @Roles([Role.STUDENT])
  @ClassroomAccess()
  @ApiOperation({
    summary: 'List my classmates',
    description:
      'Students only, open or closed, their own Section. Display name and avatar only, sorted by Display name. ' +
      'A ClassroomTeacher uses `sectionNumber` of `GET /classrooms/:id/students` instead.',
  })
  @ApiOkResponse({ type: ClassmatesPageDto })
  @ApiResponse({ status: 400, description: 'Query fails validation.' })
  @ApiResponse({
    status: 403,
    description:
      '`FORBIDDEN` for a Teacher or a Student of another Section, or `CREDENTIAL_SETUP_REQUIRED` before Credential setup.',
    schema: errorSchema(API_ERROR_CODE.FORBIDDEN),
  })
  listClassmates(
    @Param('id', ParsePositiveIntPipe) classroomId: number,
    @Param('sectionNumber', ParsePositiveIntPipe) sectionNumber: number,
    @Query() query: PageQueryDto,
  ): Promise<ClassmatesPageDto> {
    return this.enrollmentsService.listClassmates(
      classroomId,
      sectionNumber,
      query,
    );
  }

  /** A ClassroomTeacher moves one or several Students to another Section. */
  @Post(':id/students/move')
  @HttpCode(200)
  @Roles([Role.TEACHER])
  @ClassroomAccess()
  @ApiOperation({
    summary: 'Move Students to another Section',
    description:
      'ClassroomTeachers only, open or closed, even when joining is closed for that Section. Moves everyone or nobody; ' +
      'a Student already in that Section stays there.',
  })
  @ApiOkResponse()
  @ApiResponse({ status: 400, description: 'Body fails validation.' })
  @ApiResponse({
    status: 404,
    description:
      '`STUDENT_NOT_FOUND` when any of the Users has no Enrollment in the Classroom.',
    schema: errorSchema(API_ERROR_CODE.STUDENT_NOT_FOUND),
  })
  @ApiResponse({
    status: 422,
    description: 'The Classroom has no Section with that number.',
    schema: errorSchema(API_ERROR_CODE.SECTION_NOT_FOUND),
  })
  moveStudents(
    @Param('id', ParsePositiveIntPipe) classroomId: number,
    @Body() { userIds, sectionNumber }: MoveStudentsDto,
  ): Promise<void> {
    return this.enrollmentsService.moveStudents(
      classroomId,
      userIds,
      sectionNumber,
    );
  }

  /** A ClassroomTeacher removes one or several Students from the Classroom. */
  @Post(':id/students/remove')
  @HttpCode(200)
  @Roles([Role.TEACHER])
  @ClassroomAccess()
  @ApiOperation({
    summary: 'Remove Students',
    description:
      'ClassroomTeachers only, open or closed. Removes everyone or nobody. Their Submissions are kept, ' +
      'and they may join again with a Join code.',
  })
  @ApiOkResponse()
  @ApiResponse({ status: 400, description: 'Body fails validation.' })
  @ApiResponse({
    status: 404,
    description:
      '`STUDENT_NOT_FOUND` when any of the Users has no Enrollment in the Classroom.',
    schema: errorSchema(API_ERROR_CODE.STUDENT_NOT_FOUND),
  })
  removeStudents(
    @Param('id', ParsePositiveIntPipe) classroomId: number,
    @Body() { userIds }: RemoveStudentsDto,
  ): Promise<void> {
    return this.enrollmentsService.removeStudents(classroomId, userIds);
  }
}
