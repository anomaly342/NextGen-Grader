import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import { AUTH_ERROR_CODE } from '@repo/lib/auth/error-codes';
import { Role } from '@repo/prisma';
import { Controller, Get, Param, StreamableFile } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { ClassroomAccess } from '@/common/decorators/classroom-access.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { Roles } from '@/common/decorators/roles.decorator';
import { ParsePositiveIntPipe } from '@/common/pipes/parse-positive-int.pipe';
import { errorSchema } from '@/common/swagger/swagger.util';
import type { SessionUser } from '@/sessions/interfaces';
import { ProblemDto, ProblemsDto } from './dto';
import {
  CREDENTIAL_SETUP_RESPONSE,
  PROBLEM_NOT_FOUND_RESPONSE,
} from './problems.constants';
import { ProblemsService } from './problems.service';

/**
 * Problems, for the Students they are assigned to. Every route needs a
 * signed-in User who finished Credential setup.
 *
 * The `problems/:id` routes let Teachers through `@Roles`: a Teacher has no
 * Enrollment, so the service gives them the same 404 as anyone the Problem is
 * not assigned to, not a 403.
 */
@ApiTags('Problems')
@ApiResponse({
  status: 401,
  description: 'Not signed in (an Examinee session counts as not signed in).',
  schema: errorSchema(AUTH_ERROR_CODE.NOT_SIGNED_IN),
})
@Controller()
export class ProblemsController {
  constructor(private readonly problemsService: ProblemsService) {}

  /** A Student lists their own Section's opened Problems with their scores. */
  @Get('classrooms/:id/sections/:sectionNumber/problems')
  @Roles([Role.STUDENT])
  @ClassroomAccess()
  @ApiOperation({
    summary: "List my Section's Problems",
    description:
      "Students only, their own Section, open or closed. The assignments opened by now (server clock), Mandatory first, then Optional, each in the Teacher's order, with the caller's Best score and status under the Section's late rules as they are now. The Optional score adds up the opened Optional ones only, in full even above the Optional target.",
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

  /** A Student opens a Problem assigned to their Section. */
  @Get('problems/:id')
  @Roles([Role.STUDENT, Role.TEACHER])
  @ApiOperation({
    summary: 'Get a Problem',
    description:
      "The statement, limits, late rules of the caller's Section and every test case in order with its points. Sample test cases carry their input and expected output; Hidden ones carry no data.",
  })
  @ApiOkResponse({ type: ProblemDto })
  @ApiResponse(CREDENTIAL_SETUP_RESPONSE)
  @ApiResponse(PROBLEM_NOT_FOUND_RESPONSE)
  getProblem(
    @CurrentUser() sessionUser: SessionUser,
    @Param('id', ParsePositiveIntPipe) problemId: number,
  ): Promise<ProblemDto> {
    return this.problemsService.getProblem(sessionUser.id, problemId);
  }

  /** A Student opens one of the Problem's statement PDFs, by its SHA-1. */
  @Get('problems/:id/statement-pdfs/:sha1')
  @Roles([Role.STUDENT, Role.TEACHER])
  @ApiOperation({
    summary: "Open a Problem's statement PDF",
    description:
      "One of the Problem's `statementPdfSha1s`, shown in the browser. Any other value is `PROBLEM_NOT_FOUND`.",
  })
  @ApiProduces('application/pdf')
  @ApiOkResponse({
    description: 'The PDF.',
    schema: { type: 'string', format: 'binary' },
  })
  @ApiResponse(CREDENTIAL_SETUP_RESPONSE)
  @ApiResponse(PROBLEM_NOT_FOUND_RESPONSE)
  getStatementPdf(
    @CurrentUser() sessionUser: SessionUser,
    @Param('id', ParsePositiveIntPipe) problemId: number,
    @Param('sha1') sha1: string,
  ): Promise<StreamableFile> {
    return this.problemsService.getStatementPdf(
      sessionUser.id,
      problemId,
      sha1,
    );
  }
}
