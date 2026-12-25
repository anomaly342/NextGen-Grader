import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import { AUTH_ERROR_CODE } from '@repo/lib/auth/error-codes';
import { MAX_SOURCE_FILE_BYTES } from '@repo/lib/classroom/source-file';
import { PG_INT4_MAX } from '@repo/lib/url/parse-path-id';
import { Role } from '@repo/prisma';
import {
  Controller,
  DefaultValuePipe,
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
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { CappedMemoryStorage } from '@/common/classes/capped-memory-storage.class';
import { ClassroomAccess } from '@/common/decorators/classroom-access.decorator';
import { CurrentUser } from '@/common/decorators/current-user.decorator';
import { Roles } from '@/common/decorators/roles.decorator';
import { ParsePositiveIntPipe } from '@/common/pipes/parse-positive-int.pipe';
import { errorSchema } from '@/common/swagger/swagger.util';
import type { SessionUser } from '@/sessions/interfaces';
import {
  CreatedSubmissionDto,
  ProblemDto,
  ProblemsDto,
  SubmissionItemDto,
} from './dto';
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

  /** A Student lists their own Submissions to a Problem. */
  @Get('problems/:id/submissions')
  @Roles([Role.STUDENT, Role.TEACHER])
  @ApiOperation({
    summary: 'List my Submissions to a Problem',
    description:
      "The caller's own Submissions, newest first, scored under the late rules of their current Section as they are now.",
  })
  @ApiQuery({
    name: 'limit',
    required: false,
    schema: { type: 'integer', minimum: 1 },
    description: 'Only the newest this many; all of them without it.',
  })
  @ApiOkResponse({ type: [SubmissionItemDto] })
  @ApiResponse(CREDENTIAL_SETUP_RESPONSE)
  @ApiResponse(PROBLEM_NOT_FOUND_RESPONSE)
  listSubmissions(
    @CurrentUser() sessionUser: SessionUser,
    @Param('id', ParsePositiveIntPipe) problemId: number,
    // Without a limit: all of them.
    @Query(
      'limit',
      new DefaultValuePipe(String(PG_INT4_MAX)),
      ParsePositiveIntPipe,
    )
    limit: number,
  ): Promise<SubmissionItemDto[]> {
    return this.problemsService.listSubmissions(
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
  @ApiResponse(CREDENTIAL_SETUP_RESPONSE)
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
    return this.problemsService.createSubmission(
      sessionUser.id,
      problemId,
      file,
    );
  }
}
