import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import { AUTH_ERROR_CODE } from '@repo/lib/auth/error-codes';
import { MAX_SOURCE_FILE_BYTES } from '@repo/lib/classroom/source-file';
import { Role } from '@repo/prisma';
import {
  Controller,
  Get,
  Param,
  ParseFilePipe,
  Post,
  Query,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import {
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CappedMemoryStorage } from '@/common/classes/capped-memory-storage.class';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { Roles } from '@/common/decorators/roles.decorator';
import { ParsePositiveIntPipe } from '@/common/pipes/parse-positive-int.pipe';
import { errorSchema } from '@/common/swagger/swagger.util';
import {
  CREDENTIAL_SETUP_RESPONSE,
  PROBLEM_NOT_FOUND_RESPONSE,
} from '@/problems/problems.constants';
import type { SessionUser } from '@/sessions/interfaces';
import {
  CreatedSubmissionDto,
  ListSubmissionsDto,
  SubmissionDto,
  SubmissionItemDto,
} from './dto';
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

  /** A Student submits a source file to a Problem. */
  @Post('problems/:id/submissions')
  @Roles([Role.STUDENT, Role.TEACHER])
  @UseInterceptors(
    FileInterceptor('file', {
      storage: new CappedMemoryStorage(MAX_SOURCE_FILE_BYTES),
    }),
  )
  @ApiOperation({
    summary: 'Submit a source file',
    description:
      "One file, in the Classroom's language; its name does not matter beyond the extension. Creates a QUEUED Submission and queues it for judging.",
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      required: ['file'],
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiCreatedResponse({ type: CreatedSubmissionDto })
  @ApiResponse({ status: 400, description: 'No file in the request.' })
  @ApiResponse(PROBLEM_NOT_FOUND_RESPONSE)
  @ApiResponse({
    status: 409,
    description:
      '`CLASSROOM_CLOSED`, `LATE_SUBMISSIONS_CLOSED` (past the late time, and the Section takes no late Submissions), or, after the checks on the file, `SUBMISSION_IN_PROGRESS` (another Submission of the caller, to any Problem, is waiting or being judged).',
    schema: errorSchema(API_ERROR_CODE.SUBMISSION_IN_PROGRESS),
  })
  @ApiResponse({
    status: 415,
    description:
      "The file's extension is not the Classroom language's (`.c`, `.cpp`, `.java`, `.py`).",
    schema: errorSchema(API_ERROR_CODE.FILE_TYPE_NOT_ALLOWED),
  })
  @ApiResponse({
    status: 413,
    description: 'The file is over 64 KB.',
    schema: errorSchema(API_ERROR_CODE.FILE_TOO_LARGE),
  })
  @ApiResponse({
    status: 422,
    description: 'A Java file without a `public class Main`.',
    schema: errorSchema(API_ERROR_CODE.JAVA_MAIN_CLASS_MISSING),
  })
  createSubmission(
    @CurrentUser() sessionUser: SessionUser,
    @Param('id', ParsePositiveIntPipe) problemId: number,
    @UploadedFile(new ParseFilePipe())
    file: Express.Multer.File,
  ): Promise<CreatedSubmissionDto> {
    return this.submissionsService.createSubmission(
      sessionUser.id,
      problemId,
      file,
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
