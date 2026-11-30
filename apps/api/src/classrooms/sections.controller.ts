import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import { AUTH_ERROR_CODE } from '@repo/lib/auth/error-codes';
import { Role } from '@repo/prisma';
import {
  Body,
  Controller,
  Delete,
  HttpCode,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { Roles } from '@/common/decorators/roles.decorator';
import { ParsePositiveIntPipe } from '@/common/pipes/parse-positive-int.pipe';
import { errorSchema } from '@/common/swagger/swagger.util';
import type { SessionUser } from '@/sessions/interfaces/session-user.interface';
import { SectionDto } from './dto/section.dto';
import { UpdateSectionDto } from './dto/update-section.dto';
import { SectionsService } from './sections.service';

/** The Sections of a Classroom: create, close joining, regenerate the Join code and remove. Every route needs a signed-in User who finished Credential setup. */
@ApiTags('Sections')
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
@Controller('classrooms/:id/sections')
export class SectionsController {
  constructor(private readonly sectionsService: SectionsService) {}

  /** A ClassroomTeacher creates a Section. */
  @Post()
  @Roles([Role.TEACHER])
  @ApiOperation({
    summary: 'Create a Section',
    description:
      'ClassroomTeachers only, open or closed. No request body: the server picks the number (highest existing number + 1) and the Join code.',
  })
  @ApiCreatedResponse({ type: SectionDto })
  @ApiResponse({
    status: 404,
    description:
      'No such Classroom, or the caller is not one of its ClassroomTeachers.',
    schema: errorSchema(API_ERROR_CODE.CLASSROOM_NOT_FOUND),
  })
  createSection(
    @CurrentUser() sessionUser: SessionUser,
    @Param('id', ParsePositiveIntPipe) classroomId: number,
  ): Promise<SectionDto> {
    return this.sectionsService.createSection(sessionUser.id, classroomId);
  }

  /** A ClassroomTeacher closes or reopens joining for a Section. */
  @Patch(':sectionNumber')
  @Roles([Role.TEACHER])
  @ApiOperation({
    summary: 'Close or reopen joining',
    description: 'ClassroomTeachers only, open or closed.',
  })
  @ApiOkResponse()
  @ApiResponse({ status: 400, description: 'Body fails validation.' })
  @ApiResponse({
    status: 404,
    description:
      '`SECTION_NOT_FOUND` when the Classroom has no Section with that number, or `CLASSROOM_NOT_FOUND` when there is no such Classroom or the caller is not one of its ClassroomTeachers.',
    schema: errorSchema(API_ERROR_CODE.SECTION_NOT_FOUND),
  })
  updateSection(
    @CurrentUser() sessionUser: SessionUser,
    @Param('id', ParsePositiveIntPipe) classroomId: number,
    @Param('sectionNumber', ParsePositiveIntPipe) sectionNumber: number,
    @Body() body: UpdateSectionDto,
  ): Promise<void> {
    return this.sectionsService.updateSection(
      sessionUser.id,
      classroomId,
      sectionNumber,
      body,
    );
  }

  /** A ClassroomTeacher replaces a Section's Join code. */
  @Post(':sectionNumber/join-code')
  @HttpCode(200)
  @Roles([Role.TEACHER])
  @ApiOperation({
    summary: 'Regenerate the Join code',
    description:
      'ClassroomTeachers only, open or closed. The old code stops working at once; read the new one from the Classroom.',
  })
  @ApiOkResponse()
  @ApiResponse({
    status: 404,
    description:
      '`SECTION_NOT_FOUND` when the Classroom has no Section with that number, or `CLASSROOM_NOT_FOUND` when there is no such Classroom or the caller is not one of its ClassroomTeachers.',
    schema: errorSchema(API_ERROR_CODE.SECTION_NOT_FOUND),
  })
  regenerateJoinCode(
    @CurrentUser() sessionUser: SessionUser,
    @Param('id', ParsePositiveIntPipe) classroomId: number,
    @Param('sectionNumber', ParsePositiveIntPipe) sectionNumber: number,
  ): Promise<void> {
    return this.sectionsService.regenerateJoinCode(
      sessionUser.id,
      classroomId,
      sectionNumber,
    );
  }

  /** A ClassroomTeacher removes a Section. */
  @Delete(':sectionNumber')
  @HttpCode(204)
  @Roles([Role.TEACHER])
  @ApiOperation({
    summary: 'Remove a Section',
    description:
      'ClassroomTeachers only, open or closed. The other Section numbers do not change.',
  })
  @ApiNoContentResponse()
  @ApiResponse({
    status: 404,
    description:
      '`SECTION_NOT_FOUND` when the Classroom has no Section with that number, or `CLASSROOM_NOT_FOUND` when there is no such Classroom or the caller is not one of its ClassroomTeachers.',
    schema: errorSchema(API_ERROR_CODE.SECTION_NOT_FOUND),
  })
  deleteSection(
    @CurrentUser() sessionUser: SessionUser,
    @Param('id', ParsePositiveIntPipe) classroomId: number,
    @Param('sectionNumber', ParsePositiveIntPipe) sectionNumber: number,
  ): Promise<void> {
    return this.sectionsService.deleteSection(
      sessionUser.id,
      classroomId,
      sectionNumber,
    );
  }
}
