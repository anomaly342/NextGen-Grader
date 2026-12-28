import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import { AUTH_ERROR_CODE } from '@repo/lib/auth/error-codes';
import { Role } from '@repo/prisma';
import { Controller, Get, Param } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ClassroomAccess } from '@/common/decorators/classroom-access.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { Roles } from '@/common/decorators/roles.decorator';
import { ParsePositiveIntPipe } from '@/common/pipes/parse-positive-int.pipe';
import { errorSchema } from '@/common/swagger/swagger.util';
import type { SessionUser } from '@/sessions/interfaces';
import { GradesDto } from './dto';
import { GradesService } from './grades.service';

/** Grades under a Classroom's grading mode. Needs a signed-in User who finished Credential setup. */
@ApiTags('Grades')
@ApiResponse({
  status: 401,
  description: 'Not signed in (an Examinee session counts as not signed in).',
  schema: errorSchema(AUTH_ERROR_CODE.NOT_SIGNED_IN),
})
@Controller()
export class GradesController {
  constructor(private readonly gradesService: GradesService) {}

  /** A Student opens their own grades in their Section. */
  @Get('classrooms/:id/sections/:sectionNumber/grades')
  @Roles([Role.STUDENT])
  @ClassroomAccess()
  @ApiOperation({
    summary: 'Get my grades',
    description:
      "Students only, their own Section, open or closed. The caller's Mandatory and Optional shares under the Classroom's grading mode, and the assignments they come from: only those opened by now (server clock). One that has not opened counts nowhere and is not listed.",
  })
  @ApiOkResponse({ type: GradesDto })
  @ApiResponse({
    status: 403,
    description:
      '`FORBIDDEN` for a Teacher or a Student of another Section, or `CREDENTIAL_SETUP_REQUIRED` before Credential setup.',
    schema: errorSchema(API_ERROR_CODE.FORBIDDEN),
  })
  getGrades(
    @CurrentUser() sessionUser: SessionUser,
    @Param('id', ParsePositiveIntPipe) classroomId: number,
    @Param('sectionNumber', ParsePositiveIntPipe) sectionNumber: number,
  ): Promise<GradesDto> {
    return this.gradesService.getGrades(
      sessionUser.id,
      classroomId,
      sectionNumber,
    );
  }
}
