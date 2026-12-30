import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import {
  hasPublicMainClass,
  isSourceFileName,
  MAX_SOURCE_FILE_BYTES,
  SOURCE_FILE_EXTENSION,
} from '@repo/lib/classroom/source-file';
import { SUBMIT_STATUS } from '@repo/lib/classroom/submit-status';
import { IN_PROGRESS_STATUSES } from '@repo/lib/submission/submission-progress';
import { db, Language, SubmissionStatus, type ModelRow } from '@repo/prisma';
import {
  ConflictException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  StreamableFile,
  UnprocessableEntityException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { ClockService } from '@/clock/clock.service';
import { isConstraintViolation } from '@/common/utils/is-constraint-violation.util';
import { GradesService } from '@/grades/grades.service';
import { JudgeService } from '@/judge/judge.service';
import { WorkersService } from '@/judge/workers/workers.service';
import { FsObjectsService } from '@/prisma/fs-objects.service';
import { PrismaService } from '@/prisma/prisma.service';
import type { StudentAssignment } from '@/problems/interfaces';
import { ProblemsService } from '@/problems/problems.service';
import type { StudentTestcase } from '@/testcases/interfaces';
import { MAX_SHOWN_TEXT_BYTES } from '@/testcases/testcases.constants';
import { TestcasesService } from '@/testcases/testcases.service';
import type {
  CreatedSubmissionDto,
  SubmissionDto,
  SubmissionItemDto,
  SubmissionTestcaseDto,
} from './dto';
import type { OwnSubmission } from './interfaces';
import {
  IN_PROGRESS_UNIQUE_INDEX,
  SUBMISSION_PROBLEM_FOREIGN_KEY,
} from './submissions.constants';

/** Takes a Student's Submissions, and shows them as the Student who sent them sees them. */
@Injectable()
export class SubmissionsService {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly fsObjectsService: FsObjectsService,
    private readonly clockService: ClockService,
    private readonly problemsService: ProblemsService,
    private readonly gradesService: GradesService,
    private readonly testcasesService: TestcasesService,
    private readonly judgeService: JudgeService,
    private readonly workersService: WorkersService,
  ) {}

  /**
   * `userId`'s newest `limit` Submissions to the Problem, newest first, scored
   * under their current Section's late rules. 404 PROBLEM_NOT_FOUND when the
   * Problem is not open to them.
   */
  async listSubmissions(
    userId: ModelRow<'User'>['id'],
    problemId: ModelRow<'Problem'>['id'],
    limit: number,
  ): Promise<SubmissionItemDto[]> {
    const assignment = await this.problemsService.findAssignment(
      userId,
      problemId,
    );
    const [testcases, submissions] = await Promise.all([
      this.testcasesService.findTestcases(
        problemId,
        assignment.problem.maxScore,
      ),
      this.prismaService.Submission.where({ userId, problemId })
        .select('id', 'status', 'createdAt')
        .include('results', (results) =>
          results.select('testcaseId', 'verdict'),
        )
        .orderBy([
          (submission) => submission.createdAt.desc(),
          (submission) => submission.id.desc(),
        ])
        .limit(limit)
        .all(),
    ]);
    return submissions.map(({ results, ...submission }) => {
      const { rawScore: _, ...score } = this.scoreSubmission(
        assignment,
        testcases,
        submission,
        results,
      );
      return { ...submission, ...score };
    });
  }

  /** Stores the uploaded source file as a QUEUED Submission, queues it for judging and returns its id. */
  async createSubmission(
    userId: ModelRow<'User'>['id'],
    problemId: ModelRow<'Problem'>['id'],
    file: Express.Multer.File,
  ): Promise<CreatedSubmissionDto> {
    const assignment = await this.problemsService.findAssignment(
      userId,
      problemId,
    );
    const now = this.clockService.now();
    const submitStatus = this.problemsService.getSubmitStatus(assignment, now);
    if (submitStatus !== SUBMIT_STATUS.OPEN) {
      throw new ConflictException({
        code: submitStatus,
        message: 'Submissions to this Problem are closed',
      });
    }
    this.checkSourceFile(file, assignment.classroom.language);
    const inProgress = await this.prismaService.Submission.where((submission) =>
      submission.status.in(IN_PROGRESS_STATUSES),
    )
      .where({ userId })
      .select('id')
      .first();
    if (inProgress) {
      throw new ConflictException({
        code: API_ERROR_CODE.SUBMISSION_IN_PROGRESS,
        message: 'Another Submission is still being judged',
      });
    }
    // One transaction, so that a refused upload leaves no source file behind.
    const { id } = await db.transaction(async (tx) => {
      const sourceDigest = await this.fsObjectsService.store(
        file.buffer,
        `Source of User ${userId} for Problem ${problemId}`,
        tx,
      );
      return tx.orm.public.Submission.select('id')
        .create({ userId, problemId, sourceDigest, createdAt: now })
        .catch((err: unknown) => {
          // Another upload got in since the check above.
          if (isConstraintViolation(err, IN_PROGRESS_UNIQUE_INDEX)) {
            throw new ConflictException({
              code: API_ERROR_CODE.SUBMISSION_IN_PROGRESS,
              message: 'Another Submission is still being judged',
            });
          }
          // The Classroom was deleted since the check above.
          if (isConstraintViolation(err, SUBMISSION_PROBLEM_FOREIGN_KEY)) {
            throw new NotFoundException({
              code: API_ERROR_CODE.PROBLEM_NOT_FOUND,
              message: 'Problem not found',
            });
          }
          throw err;
        });
    });
    try {
      await this.judgeService.enqueue(id);
    } catch (err) {
      // The Student gets an error, so the Submission must not be judged later.
      await this.prismaService.Submission.where({ id }).delete();
      throw err;
    }
    return { id };
  }

  /**
   * One of `userId`'s own Submissions, scored under their current Section's
   * late rules. 404 SUBMISSION_NOT_FOUND when it is not theirs, 404
   * PROBLEM_NOT_FOUND when its Problem is no longer open to them.
   */
  async getSubmission(
    userId: ModelRow<'User'>['id'],
    submissionId: ModelRow<'Submission'>['id'],
  ): Promise<SubmissionDto> {
    const { submission, assignment } = await this.findSubmission(
      userId,
      submissionId,
    );
    const { problemId, sourceDigest: _digest, ...fields } = submission;
    const { id, title, maxScore, timeLimitMs, memoryLimitMb } =
      assignment.problem;
    const { closedAt: _, ...classroom } = assignment.classroom;
    const [testcases, results] = await Promise.all([
      this.testcasesService.findTestcases(problemId, maxScore),
      this.prismaService.Result.where({ submissionId })
        .select('testcaseId', 'verdict', 'timeMs', 'memoryKb', 'outputDigest')
        .all(),
    ]);
    const testcaseItems = await this.buildTestcaseItems(testcases, results);
    return {
      ...fields,
      ...this.scoreSubmission(assignment, testcases, submission, results),
      hasHealthyWorker: this.workersService.hasHealthyWorker(),
      problem: {
        id,
        title,
        maxScore,
        timeLimitMs,
        memoryLimitMb,
        allowLateSubmissions: assignment.allowLateSubmissions,
        latePenaltyPct: assignment.latePenaltyPct,
      },
      classroom: { ...classroom, sectionNumber: assignment.section.number },
      testcases: testcaseItems,
    };
  }

  /** The uploaded source file, named as the compiler takes it. The same 404s as `getSubmission`. */
  async getSource(
    userId: ModelRow<'User'>['id'],
    submissionId: ModelRow<'Submission'>['id'],
  ): Promise<StreamableFile> {
    const { submission, assignment } = await this.findSubmission(
      userId,
      submissionId,
    );
    const bytes = await this.fsObjectsService.read(submission.sourceDigest);
    const extension = SOURCE_FILE_EXTENSION[assignment.classroom.language];
    return new StreamableFile(bytes, {
      type: 'text/plain; charset=utf-8',
      disposition: `attachment; filename="Main${extension}"`,
    });
  }

  /** Refuses a source file the judge could not take, whatever the Student's code does. */
  private checkSourceFile(file: Express.Multer.File, language: Language): void {
    if (!isSourceFileName(file.originalname, language)) {
      throw new UnsupportedMediaTypeException({
        code: API_ERROR_CODE.FILE_TYPE_NOT_ALLOWED,
        message: "The file is not in the Classroom's language",
      });
    }
    if (file.size > MAX_SOURCE_FILE_BYTES) {
      throw new PayloadTooLargeException({
        code: API_ERROR_CODE.FILE_TOO_LARGE,
        message: 'The file is over 64 KB',
      });
    }
    if (
      language === Language.JAVA &&
      !hasPublicMainClass(new TextDecoder().decode(file.buffer))
    ) {
      throw new UnprocessableEntityException({
        code: API_ERROR_CODE.JAVA_MAIN_CLASS_MISSING,
        message: 'The file has no public class Main',
      });
    }
  }

  /** `userId`'s own Submission and its Problem's assignment to them; throws the 404 of either. */
  private async findSubmission(
    userId: ModelRow<'User'>['id'],
    submissionId: ModelRow<'Submission'>['id'],
  ): Promise<OwnSubmission> {
    const submission = await this.prismaService.Submission.where({
      id: submissionId,
      userId,
    })
      .select(
        'id',
        'status',
        'createdAt',
        'compilerMessage',
        'problemId',
        'sourceDigest',
      )
      .first();
    if (!submission) {
      throw new NotFoundException({
        code: API_ERROR_CODE.SUBMISSION_NOT_FOUND,
        message: 'Submission not found',
      });
    }
    return {
      submission,
      assignment: await this.problemsService.findAssignment(
        userId,
        submission.problemId,
      ),
    };
  }

  /** The Submission's scores before and after the late rules, null unless `DONE`, and whether it was late. */
  private scoreSubmission(
    assignment: StudentAssignment,
    testcases: readonly StudentTestcase[],
    { status, createdAt }: Pick<ModelRow<'Submission'>, 'status' | 'createdAt'>,
    results: readonly Pick<ModelRow<'Result'>, 'testcaseId' | 'verdict'>[],
  ): Pick<SubmissionDto, 'rawScore' | 'score' | 'isLate'> {
    const rawScore =
      status === SubmissionStatus.DONE
        ? this.gradesService.getRawScore(
            assignment.problem.maxScore,
            testcases,
            results,
          )
        : null;
    return {
      rawScore,
      ...this.gradesService.scoreSubmission(assignment, createdAt, rawScore),
    };
  }

  /** Each of `testcases` with the Submission's Result on it; only a Sample one carries its files' text. */
  private async buildTestcaseItems(
    testcases: readonly StudentTestcase[],
    results: readonly Pick<
      ModelRow<'Result'>,
      'testcaseId' | 'verdict' | 'timeMs' | 'memoryKb' | 'outputDigest'
    >[],
  ): Promise<SubmissionTestcaseDto[]> {
    const resultByTestcaseId = new Map(
      results.map((result) => [result.testcaseId, result]),
    );
    return Promise.all(
      testcases.map(async ({ id, weight: _, files, ...testcase }) => {
        let item: SubmissionTestcaseDto = {
          ...testcase,
          input: null,
          output: null,
          result: null,
        };
        if (files) {
          const input = await this.fsObjectsService.readCutText(
            files.inputDigest,
            MAX_SHOWN_TEXT_BYTES,
          );
          const output = await this.fsObjectsService.readCutText(
            files.outputDigest,
            MAX_SHOWN_TEXT_BYTES,
          );
          item = { ...item, input, output };
        }
        const savedResult = resultByTestcaseId.get(id);
        if (savedResult) {
          const result = await this.testcasesService.toStudentResult(
            testcase.visibility,
            testcase.points,
            savedResult,
          );
          item = { ...item, result };
        }
        return item;
      }),
    );
  }
}
