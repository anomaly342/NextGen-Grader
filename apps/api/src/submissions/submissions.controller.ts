import { AUTH_ERROR_CODE } from '@repo/lib/auth/error-codes';
import { Role } from '@repo/prisma';
import { Controller, Get, Param, Query, StreamableFile } from '@nestjs/common';
import {
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { Roles } from '@/common/decorators/roles.decorator';
import { ParsePositiveIntPipe } from '@/common/pipes/parse-positive-int.pipe';
import { errorSchema } from '@/common/swagger/swagger.util';
import {
  CREDENTIAL_SETUP_RESPONSE,
  PROBLEM_NOT_FOUND_RESPONSE,
} from '@/problems/problems.constants';
import type { SessionUser } from '@/sessions/interfaces';
import { ListSubmissionsDto, SubmissionDto, SubmissionItemDto } from './dto';
import { SUBMISSION_NOT_FOUND_RESPONSE } from './submissions.constants';
import { SubmissionsService } from './submissions.service';

/**
 * Submissions, for the Student who sent them. A Teacher passes `@Roles` and
 * gets the same 404 as anyone else the Problem or Submission is not open to.
 */
@ApiTags('Submissions')
@ApiResponse({
  status: 401,
  description: 'Not signed in (an Examinee session counts as not signed in).',
  schema: errorSchema(AUTH_ERROR_CODE.NOT_SIGNED_IN),
})
@ApiResponse(CREDENTIAL_SETUP_RESPONSE)
@Controller()
export class SubmissionsController {
  constructor(private readonly submissionsService: SubmissionsService) {}

  /** A Student lists their own Submissions to a Problem. */
  @Get('problems/:id/submissions')
  @Roles([Role.STUDENT, Role.TEACHER])
  @ApiOperation({
    summary: 'List my Submissions to a Problem',
    description:
      "The caller's own Submissions, newest first, scored under the late rules of their current Section as they are now.",
  })
  @ApiOkResponse({ type: [SubmissionItemDto] })
  @ApiResponse(PROBLEM_NOT_FOUND_RESPONSE)
  listSubmissions(
    @CurrentUser() sessionUser: SessionUser,
    @Param('id', ParsePositiveIntPipe) problemId: number,
    @Query() { limit }: ListSubmissionsDto,
  ): Promise<SubmissionItemDto[]> {
    return this.submissionsService.listSubmissions(
      sessionUser.id,
      problemId,
      limit,
    );
  }

  /** A Student opens one of their Submissions. */
  @Get('submissions/:id')
  @Roles([Role.STUDENT, Role.TEACHER])
  @ApiOperation({
    summary: 'Get one of my Submissions',
    description:
      "Its status, score under the late rules of the caller's current Section, compiler message and every test case with its Result so far. Sample test cases carry the input, the expected output and the caller's output, each cut short; Hidden ones only the verdict, points, time and memory.",
  })
  @ApiOkResponse({ type: SubmissionDto })
  @ApiResponse(SUBMISSION_NOT_FOUND_RESPONSE)
  getSubmission(
    @CurrentUser() sessionUser: SessionUser,
    @Param('id', ParsePositiveIntPipe) submissionId: number,
  ): Promise<SubmissionDto> {
    return this.submissionsService.getSubmission(sessionUser.id, submissionId);
  }

  /** A Student downloads the code of one of their Submissions. */
  @Get('submissions/:id/source')
  @Roles([Role.STUDENT, Role.TEACHER])
  @ApiOperation({
    summary: "Download one of my Submissions' source",
    description:
      "The uploaded file, unchanged, as `Main` with the Classroom language's extension.",
  })
  @ApiProduces('text/plain')
  @ApiOkResponse({
    description: 'The source file.',
    schema: { type: 'string', format: 'binary' },
  })
  @ApiResponse(SUBMISSION_NOT_FOUND_RESPONSE)
  getSource(
    @CurrentUser() sessionUser: SessionUser,
    @Param('id', ParsePositiveIntPipe) submissionId: number,
  ): Promise<StreamableFile> {
    return this.submissionsService.getSource(sessionUser.id, submissionId);
  }
}
