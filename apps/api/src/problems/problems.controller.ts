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
import { ProblemsDto } from './dto';
import { ProblemsService } from './problems.service';

/** Problems: for now, the Problems of a Section with the caller's scores. Every route needs a signed-in User who finished Credential setup. */
@ApiTags('Problems')
@ApiResponse({
  status: 401,
  description: 'Not signed in (an Examinee session counts as not signed in).',
  schema: errorSchema(AUTH_ERROR_CODE.NOT_SIGNED_IN),
})
@Controller('classrooms')
export class ProblemsController {
  constructor(private readonly problemsService: ProblemsService) {}

  /** A Student lists their own Section's opened Problems with their scores. */
  @Get(':id/sections/:sectionNumber/problems')
  @Roles([Role.STUDENT])
  @ClassroomAccess()
  @ApiOperation({
    summary: "List my Section's Problems",
    description:
      "Students only, their own Section, open or closed. The assignments opened by now (server clock), Mandatory first, then Optional, each in the Teacher's order, with the caller's Best score and Solved / Tried / Not tried under the Section's late rules as they are now.",
  })
  @ApiOkResponse({ type: ProblemsDto })
  @ApiResponse({
    status: 403,
    description:
      '`FORBIDDEN` for a Teacher or a Student of another Section, or `CREDENTIAL_SETUP_REQUIRED` before Credential setup.',
    schema: errorSchema(API_ERROR_CODE.FORBIDDEN),
  })
  listProblems(
    @CurrentUser() sessionUser: SessionUser,
    @Param('id', ParsePositiveIntPipe) classroomId: number,
    @Param('sectionNumber', ParsePositiveIntPipe) sectionNumber: number,
  ): Promise<ProblemsDto> {
    return this.problemsService.listProblems(
      sessionUser.id,
      classroomId,
      sectionNumber,
    );
  }
}
