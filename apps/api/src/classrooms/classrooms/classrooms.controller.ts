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
import { ClassroomAccess } from '@/common/decorators/classroom-access.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { Roles } from '@/common/decorators/roles.decorator';
import { ParsePositiveIntPipe } from '@/common/pipes/parse-positive-int.pipe';
import { errorSchema } from '@/common/swagger/swagger.util';
import type { SessionUser } from '@/sessions/interfaces';
import { ClassroomsService } from './classrooms.service';
import {
  ClassroomTeacherUserDto,
  ClassroomTeacherViewDto,
  CreateClassroomDto,
  CreatedClassroomDto,
  ListMyClassroomsDto,
  MyClassroomsPageDto,
  SearchTeacherCandidatesDto,
  StudentTeachersDto,
  StudentViewDto,
  TeacherCandidatesPageDto,
  UpdateClassroomDto,
} from './dto';

/** Classrooms: create, open, edit, close, reopen and delete, and their ClassroomTeachers. Every route needs a signed-in User who finished Credential setup. */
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

  /** One page of the caller's own Classrooms. */
  @Get()
  @Roles([Role.STUDENT, Role.TEACHER])
  @ApiOperation({
    summary: 'List my Classrooms',
    description:
      'A Teacher gets the Classrooms where they are a ClassroomTeacher, a Student those where they have an Enrollment, each with their `sectionNumber`; closed ones too unless `includeClosed` is `false`. ' +
      '`term` sorts by academic year, then semester. Ties are broken by id, in the same `order`.',
  })
  @ApiOkResponse({ type: MyClassroomsPageDto })
  listMyClassrooms(
    @CurrentUser() sessionUser: SessionUser,
    @Query() query: ListMyClassroomsDto,
  ): Promise<MyClassroomsPageDto> {
    return this.classroomsService.listMyClassrooms(sessionUser, query);
  }

  /** Opens a Classroom the caller belongs to. */
  @Get(':id')
  @Roles([Role.STUDENT, Role.TEACHER])
  @ClassroomAccess()
  @ApiOperation({
    summary: 'Open a Classroom',
    description:
      'For a ClassroomTeacher: every field, the ClassroomTeachers and the id and number of each Section; `ownerId` is the owner. ' +
      'For an enrolled Student: the course fields and their Section number (the teachers: `GET /classrooms/:id/teachers`). ' +
      'Anyone else gets the same 404 as for a Classroom that does not exist.',
  })
  @ApiExtraModels(ClassroomTeacherViewDto, StudentViewDto)
  @ApiOkResponse({
    schema: {
      oneOf: [
        { $ref: getSchemaPath(ClassroomTeacherViewDto) },
        { $ref: getSchemaPath(StudentViewDto) },
      ],
    },
  })
  getClassroom(
    @CurrentUser() sessionUser: SessionUser,
    @Param('id', ParsePositiveIntPipe) classroomId: number,
  ): Promise<ClassroomTeacherViewDto | StudentViewDto> {
    if (sessionUser.role === Role.TEACHER) {
      return this.classroomsService.getTeacherView(classroomId);
    }
    return this.classroomsService.getStudentView(sessionUser.id, classroomId);
  }

  /** An enrolled Student lists who runs the Classroom and who teaches their Section. */
  @Get(':id/teachers')
  @Roles([Role.STUDENT])
  @ClassroomAccess()
  @ApiOperation({
    summary: 'List the teachers',
    description:
      "Students only, open or closed. The ClassroomTeachers and the Section teachers of the caller's Section, " +
      'by Display name and avatar only; nothing tells who the owner is.',
  })
  @ApiOkResponse({ type: StudentTeachersDto })
  listTeachers(
    @CurrentUser() sessionUser: SessionUser,
    @Param('id', ParsePositiveIntPipe) classroomId: number,
  ): Promise<StudentTeachersDto> {
    return this.classroomsService.listTeachersForStudent(
      sessionUser.id,
      classroomId,
    );
  }

  /** A ClassroomTeacher changes a Classroom. */
  @Patch(':id')
  @Roles([Role.TEACHER])
  @ClassroomAccess()
  @ApiOperation({
    summary: 'Edit a Classroom',
    description:
      'ClassroomTeachers only, open or closed. A field left out keeps its current value. ' +
      '`null` clears `description`, `optionalPoints` or `optionalTarget`. The language cannot change. ' +
      'Grading settings are checked after merging with the current values.',
  })
  @ApiOkResponse()
  @ApiResponse({
    status: 400,
    description:
      'Body fails validation (`null` for a required field and `language` included), or `GRADING_SETTINGS_INVALID` when the merged settings do not fit the grading mode.',
    schema: errorSchema(API_ERROR_CODE.GRADING_SETTINGS_INVALID),
  })
  @ApiResponse({
    status: 409,
    description:
      'The grading mode becomes All-mandatory while Optional Problems are assigned. ' +
      '`optionalAssignmentCount` counts the Optional assignments over all Sections, the ones not open yet included.',
    schema: errorSchema(API_ERROR_CODE.OPTIONAL_PROBLEMS_ASSIGNED, {
      optionalAssignmentCount: { type: 'integer', minimum: 1, example: 3 },
    }),
  })
  updateClassroom(
    @Param('id', ParsePositiveIntPipe) classroomId: number,
    @Body() body: UpdateClassroomDto = {}, // a request with no body edits nothing
  ): Promise<void> {
    return this.classroomsService.updateClassroom(classroomId, body);
  }

  /** A ClassroomTeacher closes a Classroom. */
  @Post(':id/close')
  @HttpCode(200)
  @Roles([Role.TEACHER])
  @ClassroomAccess()
  @ApiOperation({
    summary: 'Close a Classroom',
    description:
      'ClassroomTeachers only. Sets `closedAt` to the server time; closing a closed Classroom keeps its first closed time.',
  })
  @ApiOkResponse()
  closeClassroom(
    @Param('id', ParsePositiveIntPipe) classroomId: number,
  ): Promise<void> {
    return this.classroomsService.closeClassroom(classroomId);
  }

  /** A ClassroomTeacher opens a closed Classroom again. */
  @Post(':id/reopen')
  @HttpCode(200)
  @Roles([Role.TEACHER])
  @ClassroomAccess()
  @ApiOperation({
    summary: 'Reopen a Classroom',
    description:
      'ClassroomTeachers only. Clears `closedAt`; reopening an open Classroom changes nothing.',
  })
  @ApiOkResponse()
  reopenClassroom(
    @Param('id', ParsePositiveIntPipe) classroomId: number,
  ): Promise<void> {
    return this.classroomsService.reopenClassroom(classroomId);
  }

  /** The Classroom owner deletes a Classroom with everything in it. */
  @Delete(':id')
  @HttpCode(204)
  @Roles([Role.TEACHER])
  @ClassroomAccess({ ownerOnly: true })
  @ApiOperation({
    summary: 'Delete a Classroom with everything in it',
    description:
      'The Classroom owner only, open or closed. Erases its Sections, Enrollments, Problems, test cases, Submissions and Results, ' +
      'and so every grade, in one transaction; nothing brings them back. ' +
      'Submissions of removed Students and those still being judged are erased too.',
  })
  @ApiNoContentResponse()
  deleteClassroom(
    @CurrentUser() sessionUser: SessionUser,
    @Param('id', ParsePositiveIntPipe) classroomId: number,
  ): Promise<void> {
    return this.classroomsService.deleteClassroom(sessionUser.id, classroomId);
  }

  /** The Classroom owner searches for Teachers to add. */
  @Get(':id/teacher-candidates')
  @Roles([Role.TEACHER])
  @ClassroomAccess({ ownerOnly: true })
  @ApiOperation({
    summary: 'Search Teachers to add',
    description:
      'The Classroom owner only. Teachers whose email or Display name contains `searchInput`, leaving out current ClassroomTeachers.',
  })
  @ApiOkResponse({ type: TeacherCandidatesPageDto })
  @ApiResponse({ status: 400, description: 'Query fails validation.' })
  searchTeacherCandidates(
    @Param('id', ParsePositiveIntPipe) classroomId: number,
    @Query() query: SearchTeacherCandidatesDto,
  ): Promise<TeacherCandidatesPageDto> {
    return this.classroomsService.searchTeacherCandidates(classroomId, query);
  }

  /** The Classroom owner adds a Teacher as a ClassroomTeacher. */
  @Post(':id/teachers')
  @HttpCode(200)
  @Roles([Role.TEACHER])
  @ClassroomAccess({ ownerOnly: true })
  @ApiOperation({
    summary: 'Add a ClassroomTeacher',
    description: 'The Classroom owner only. The User must be a Teacher.',
  })
  @ApiOkResponse()
  @ApiResponse({ status: 400, description: 'Body fails validation.' })
  @ApiResponse({
    status: 409,
    description: 'The Teacher is already a ClassroomTeacher here.',
    schema: errorSchema(API_ERROR_CODE.ALREADY_CLASSROOM_TEACHER),
  })
  @ApiResponse({
    status: 422,
    description: 'The User is not a Teacher, or does not exist.',
    schema: errorSchema(API_ERROR_CODE.NOT_A_TEACHER),
  })
  addClassroomTeacher(
    @Param('id', ParsePositiveIntPipe) classroomId: number,
    @Body() { userId }: ClassroomTeacherUserDto,
  ): Promise<void> {
    return this.classroomsService.addClassroomTeacher(classroomId, userId);
  }

  /** The Classroom owner removes a ClassroomTeacher, or a ClassroomTeacher leaves. */
  @Delete(':id/teachers/:userId')
  @HttpCode(204)
  @Roles([Role.TEACHER])
  @ClassroomAccess()
  @ApiOperation({
    summary: 'Remove a ClassroomTeacher, or leave',
    description:
      'The Classroom owner removes anyone but themselves; another ClassroomTeacher removes only themselves.',
  })
  @ApiNoContentResponse()
  @ApiResponse({
    status: 403,
    description:
      '`FORBIDDEN` for a Student or a ClassroomTeacher removing someone else without being the owner, or `CREDENTIAL_SETUP_REQUIRED` before Credential setup.',
    schema: errorSchema(API_ERROR_CODE.FORBIDDEN),
  })
  @ApiResponse({
    status: 409,
    description: '`userId` is the Classroom owner, whoever asks.',
    schema: errorSchema(API_ERROR_CODE.OWNER_CANNOT_BE_REMOVED),
  })
  @ApiResponse({
    status: 422,
    description: '`userId` is not a ClassroomTeacher of this Classroom.',
    schema: errorSchema(API_ERROR_CODE.NOT_A_CLASSROOM_TEACHER),
  })
  removeClassroomTeacher(
    @CurrentUser() sessionUser: SessionUser,
    @Param('id', ParsePositiveIntPipe) classroomId: number,
    @Param('userId', ParsePositiveIntPipe) userId: number,
  ): Promise<void> {
    return this.classroomsService.removeClassroomTeacher(
      sessionUser.id,
      classroomId,
      userId,
    );
  }

  /** The Classroom owner hands ownership to another ClassroomTeacher. */
  @Post(':id/owner')
  @HttpCode(200)
  @Roles([Role.TEACHER])
  @ClassroomAccess({ ownerOnly: true })
  @ApiOperation({
    summary: 'Hand over ownership',
    description:
      'The Classroom owner only, to a current ClassroomTeacher. The previous owner stays a ClassroomTeacher and may then leave.',
  })
  @ApiOkResponse()
  @ApiResponse({ status: 400, description: 'Body fails validation.' })
  @ApiResponse({
    status: 422,
    description: 'The User is not a ClassroomTeacher of this Classroom.',
    schema: errorSchema(API_ERROR_CODE.NOT_A_CLASSROOM_TEACHER),
  })
  transferOwner(
    @CurrentUser() sessionUser: SessionUser,
    @Param('id', ParsePositiveIntPipe) classroomId: number,
    @Body() { userId }: ClassroomTeacherUserDto,
  ): Promise<void> {
    return this.classroomsService.transferOwner(
      sessionUser.id,
      classroomId,
      userId,
    );
  }
}
