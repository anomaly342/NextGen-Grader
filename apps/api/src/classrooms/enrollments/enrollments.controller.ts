import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import { AUTH_ERROR_CODE } from '@repo/lib/auth/error-codes';
import { Role } from '@repo/prisma';
import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiExtraModels,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
  getSchemaPath,
} from '@nestjs/swagger';
import { PageQueryDto } from '@/classrooms/classrooms/dto/page-query.dto';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { Roles } from '@/common/decorators/roles.decorator';
import { ParsePositiveIntPipe } from '@/common/pipes/parse-positive-int.pipe';
import { errorSchema } from '@/common/swagger/swagger.util';
import type { SessionUser } from '@/sessions/interfaces/session-user.interface';
import { ClassmatesPageDto } from './dto/classmates-page.dto';
import { ClassroomStudentsPageDto } from './dto/classroom-students-page.dto';
import { JoinClassroomDto } from './dto/join-classroom.dto';
import { JoinedClassroomDto } from './dto/joined-classroom.dto';
import { MoveStudentDto } from './dto/move-student.dto';
import { MySectionDto } from './dto/my-section.dto';
import { SectionStudentsPageDto } from './dto/section-students-page.dto';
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
  @ApiOperation({
    summary: 'Get my Section number',
    description:
      'Students only, open or closed. The number of the Section the caller is enrolled in; nothing else.',
  })
  @ApiOkResponse({ type: MySectionDto })
  @ApiResponse({
    status: 404,
    description: 'No such Classroom, or the caller has no Enrollment in it.',
    schema: errorSchema(API_ERROR_CODE.CLASSROOM_NOT_FOUND),
  })
  getMySection(
    @CurrentUser() sessionUser: SessionUser,
    @Param('id', ParsePositiveIntPipe) classroomId: number,
  ): Promise<MySectionDto> {
    return this.enrollmentsService.getMySection(sessionUser.id, classroomId);
  }

  /** A ClassroomTeacher lists every Student of the Classroom. */
  @Get(':id/students')
  @Roles([Role.TEACHER])
  @ApiOperation({
    summary: 'List every Student',
    description:
      'ClassroomTeachers only, open or closed. Sorted by Section number, then Display name.',
  })
  @ApiOkResponse({ type: ClassroomStudentsPageDto })
  @ApiResponse({ status: 400, description: 'Query fails validation.' })
  @ApiResponse({
    status: 404,
    description:
      'No such Classroom, or the caller is not one of its ClassroomTeachers.',
    schema: errorSchema(API_ERROR_CODE.CLASSROOM_NOT_FOUND),
  })
  listClassroomStudents(
    @CurrentUser() sessionUser: SessionUser,
    @Param('id', ParsePositiveIntPipe) classroomId: number,
    @Query() query: PageQueryDto,
  ): Promise<ClassroomStudentsPageDto> {
    return this.enrollmentsService.listClassroomStudents(
      sessionUser.id,
      classroomId,
      query,
    );
  }

  /** A ClassroomTeacher lists one Section's Students, or a Student their own Section's. */
  @Get(':id/sections/:sectionNumber/students')
  @Roles([Role.STUDENT, Role.TEACHER])
  @ApiOperation({
    summary: "List one Section's Students",
    description:
      'For a ClassroomTeacher: any Section. For an enrolled Student: their own Section, with Display name and avatar only. ' +
      'Open or closed. Sorted by Display name.',
  })
  @ApiExtraModels(SectionStudentsPageDto, ClassmatesPageDto)
  @ApiOkResponse({
    schema: {
      anyOf: [
        { $ref: getSchemaPath(SectionStudentsPageDto) },
        { $ref: getSchemaPath(ClassmatesPageDto) },
      ],
    },
  })
  @ApiResponse({ status: 400, description: 'Query fails validation.' })
  @ApiResponse({
    status: 403,
    description:
      '`FORBIDDEN` for a Student of another Section, or `CREDENTIAL_SETUP_REQUIRED` before Credential setup.',
    schema: errorSchema(API_ERROR_CODE.FORBIDDEN),
  })
  @ApiResponse({
    status: 404,
    description:
      '`SECTION_NOT_FOUND` when the Classroom has no Section with that number, or `CLASSROOM_NOT_FOUND` when there is no such Classroom or the caller is not a member.',
    schema: errorSchema(API_ERROR_CODE.SECTION_NOT_FOUND),
  })
  listSectionStudents(
    @CurrentUser() sessionUser: SessionUser,
    @Param('id', ParsePositiveIntPipe) classroomId: number,
    @Param('sectionNumber', ParsePositiveIntPipe) sectionNumber: number,
    @Query() query: PageQueryDto,
  ): Promise<SectionStudentsPageDto | ClassmatesPageDto> {
    return this.enrollmentsService.listSectionStudents(
      sessionUser.id,
      classroomId,
      sectionNumber,
      query,
    );
  }

  /** A ClassroomTeacher moves a Student to another Section. */
  @Patch(':id/students/:userId')
  @Roles([Role.TEACHER])
  @ApiOperation({
    summary: 'Move a Student to another Section',
    description:
      'ClassroomTeachers only, open or closed, even when joining is closed for that Section.',
  })
  @ApiOkResponse()
  @ApiResponse({ status: 400, description: 'Body fails validation.' })
  @ApiResponse({
    status: 404,
    description:
      '`STUDENT_NOT_FOUND` when the User has no Enrollment in the Classroom, or `CLASSROOM_NOT_FOUND` when there is no such Classroom or the caller is not one of its ClassroomTeachers.',
    schema: errorSchema(API_ERROR_CODE.STUDENT_NOT_FOUND),
  })
  @ApiResponse({
    status: 422,
    description: 'The Classroom has no Section with that number.',
    schema: errorSchema(API_ERROR_CODE.SECTION_NOT_FOUND),
  })
  moveStudent(
    @CurrentUser() sessionUser: SessionUser,
    @Param('id', ParsePositiveIntPipe) classroomId: number,
    @Param('userId', ParsePositiveIntPipe) movedUserId: number,
    @Body() { sectionNumber }: MoveStudentDto,
  ): Promise<void> {
    return this.enrollmentsService.moveStudent(
      sessionUser.id,
      classroomId,
      movedUserId,
      sectionNumber,
    );
  }

  /** A ClassroomTeacher removes a Student from the Classroom. */
  @Delete(':id/students/:userId')
  @HttpCode(204)
  @Roles([Role.TEACHER])
  @ApiOperation({
    summary: 'Remove a Student',
    description:
      'ClassroomTeachers only, open or closed. The Student may join again with a Join code.',
  })
  @ApiNoContentResponse()
  @ApiResponse({
    status: 404,
    description:
      '`STUDENT_NOT_FOUND` when the User has no Enrollment in the Classroom, or `CLASSROOM_NOT_FOUND` when there is no such Classroom or the caller is not one of its ClassroomTeachers.',
    schema: errorSchema(API_ERROR_CODE.STUDENT_NOT_FOUND),
  })
  removeStudent(
    @CurrentUser() sessionUser: SessionUser,
    @Param('id', ParsePositiveIntPipe) classroomId: number,
    @Param('userId', ParsePositiveIntPipe) removedUserId: number,
  ): Promise<void> {
    return this.enrollmentsService.removeStudent(
      sessionUser.id,
      classroomId,
      removedUserId,
    );
  }
}
