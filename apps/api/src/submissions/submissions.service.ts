import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import { SOURCE_FILE_EXTENSION } from '@repo/lib/classroom/source-file';
import { TestcaseVisibility, type ModelRow } from '@repo/prisma';
import { Injectable, NotFoundException, StreamableFile } from '@nestjs/common';
import { getPoints } from '@/common/utils/get-points.util';
import { JudgeService } from '@/judge/judge.service';
import { WorkersService } from '@/judge/workers/workers.service';
import { FsObjectsService } from '@/prisma/fs-objects.service';
import { PrismaService } from '@/prisma/prisma.service';
import { ProblemsService } from '@/problems/problems.service';
import type {
  SubmissionDto,
  SubmissionItemDto,
  SubmissionTestcaseDto,
} from './dto';
import type { OwnSubmission } from './interfaces';
import { MAX_SHOWN_TEXT_BYTES } from './submissions.constants';

/** Submissions as the Student who sent them sees them. */
@Injectable()
export class SubmissionsService {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly fsObjectsService: FsObjectsService,
    private readonly problemsService: ProblemsService,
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
      ...this.problemsService.scoreSubmission(
        assignment,
        submission.createdAt,
        rawScore,
      ),
    }));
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
      ...this.problemsService.scoreSubmission(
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
