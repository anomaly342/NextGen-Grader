import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import {
  hasPublicMainClass,
  isSourceFileName,
  MAX_SOURCE_FILE_BYTES,
  SOURCE_FILE_EXTENSION,
} from '@repo/lib/classroom/source-file';
import { SUBMIT_STATUS } from '@repo/lib/classroom/submit-status';
import { db, Language, TestcaseVisibility, type ModelRow } from '@repo/prisma';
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
import { getPoints } from '@/common/utils/get-points.util';
import { isConstraintViolation } from '@/common/utils/is-constraint-violation.util';
import { GradesService } from '@/grades/grades.service';
import { JudgeService } from '@/judge/judge.service';
import { WorkersService } from '@/judge/workers/workers.service';
import { FsObjectsService } from '@/prisma/fs-objects.service';
import { PrismaService } from '@/prisma/prisma.service';
import { ProblemsService } from '@/problems/problems.service';
import type {
  CreatedSubmissionDto,
  SubmissionDto,
  SubmissionItemDto,
  SubmissionTestcaseDto,
} from './dto';
import type { OwnSubmission } from './interfaces';
import {
  IN_PROGRESS_STATUSES,
  IN_PROGRESS_UNIQUE_INDEX,
  MAX_SHOWN_TEXT_BYTES,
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
    const submissions = await this.prismaService.Submission.where({
      userId,
      problemId,
    })
      .select('id', 'status', 'createdAt', 'rawScore')
      .orderBy([
        (submission) => submission.createdAt.desc(),
        (submission) => submission.id.desc(),
      ])
      .limit(limit)
      .all();
    return submissions.map(({ rawScore, ...submission }) => ({
      ...submission,
      ...this.gradesService.scoreSubmission(
        assignment,
        submission.createdAt,
        rawScore,
      ),
    }));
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
    const testcases = await this.findTestcases(
      submissionId,
      problemId,
      maxScore,
    );
    return {
      ...fields,
      ...this.gradesService.scoreSubmission(
        assignment,
        submission.createdAt,
        submission.rawScore,
      ),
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
      testcases,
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
        'rawScore',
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

  /** Every test case in order with the Submission's Result on it; only a Sample one carries its files' text. */
  private async findTestcases(
    submissionId: ModelRow<'Submission'>['id'],
    problemId: ModelRow<'Problem'>['id'],
    maxScore: ModelRow<'Problem'>['maxScore'],
  ): Promise<SubmissionTestcaseDto[]> {
    const testcases = await this.prismaService.Testcase.where({ problemId })
      .select(
        'position',
        'visibility',
        'weight',
        'timeLimitMs',
        'memoryLimitMb',
        'inputDigest',
        'outputDigest',
      )
      .include('results', (results) =>
        results
          .select('verdict', 'timeMs', 'memoryKb', 'outputDigest')
          .where({ submissionId }),
      )
      .orderBy((testcase) => testcase.position.asc())
      .all();
    const totalWeight = testcases.reduce((sum, { weight }) => sum + weight, 0);
    return Promise.all(
      testcases.map(
        async ({
          weight,
          inputDigest,
          outputDigest,
          results: [result],
          ...testcase
        }) => {
          const isSample = testcase.visibility === TestcaseVisibility.SAMPLE;
          const points = getPoints(maxScore, weight, totalWeight);
          let item: SubmissionTestcaseDto = {
            ...testcase,
            points,
            input: null,
            expectedOutput: null,
            result: null,
          };
          if (isSample) {
            const input = await this.fsObjectsService.readCutText(
              inputDigest,
              MAX_SHOWN_TEXT_BYTES,
            );
            const expectedOutput = await this.fsObjectsService.readCutText(
              outputDigest,
              MAX_SHOWN_TEXT_BYTES,
            );
            item = { ...item, input, expectedOutput };
          }
          if (result) {
            // A now Hidden test case may still have the output from when it was a Sample.
            const shownDigest = isSample ? result.outputDigest : null;
            const shownResult = await this.judgeService.toResultDto(
              { ...result, outputDigest: shownDigest },
              points,
            );
            item = { ...item, result: shownResult };
          }
          return item;
        },
      ),
    );
  }
}
