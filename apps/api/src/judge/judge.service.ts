import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PRIORITY_LIMIT, type Queue } from 'bullmq';
import {
  SUBMISSION_EVENT,
  type SubmissionResultEvent,
  type SubmissionStatusEvent,
} from '@repo/lib/submission/submission-events';
import { db, SubmissionStatus, Verdict, type ModelRow } from '@repo/prisma';
import { getPoints } from '@/common/utils/get-points.util';
import { FsObjectsService } from '@/prisma/fs-objects.service';
import { PrismaService } from '@/prisma/prisma.service';
import { SocketsGateway } from '@/sockets/sockets.gateway';
import type { SubmissionResultDto } from '@/submissions/dto';
import {
  IN_PROGRESS_STATUSES,
  MAX_SHOWN_TEXT_BYTES,
} from '@/submissions/submissions.constants';
import { MS_PER_SECOND } from '@/cms/cms.constants';
import { CmsJobsService } from '@/cms/cms-jobs.service';
import type {
  CmsCompiledJob,
  CmsEvaluatedJob,
  CmsJobFields,
} from '@/cms/interfaces';
import { JudgeConfigService } from './config/config.service';
import { WorkersClosedError } from './workers/classes/workers-closed-error.class';
import { WorkersError } from './workers/classes/workers-error.class';
import { WorkersService } from './workers/workers.service';
import {
  COMPILATION_REPLY_TIMEOUT_MS,
  EVALUATION_REPLY_MARGIN_MS,
  EVALUATION_REPLY_TIME_LIMIT_FACTOR,
  JUDGE_JOB_NAME,
  JUDGE_JOB_OPTIONS,
  JUDGE_QUEUE_NAME,
} from './judge.constants';
import type { JudgeJobData, SubmissionToJudge } from './interfaces';
import type { SubmissionJudging } from './workers/interfaces';

/**
 * Judges Submissions on the CMS Workers (ADR 0007): one BullMQ job per
 * Submission, judged in the order they arrived (`JudgeProcessor` takes them
 * off the queue). Each job compiles the source, then runs every test case,
 * spread over the free Workers, saving each status change and each test
 * case's Result as it happens and then pushing it to the Student.
 */
@Injectable()
export class JudgeService {
  private readonly logger = new Logger(JudgeService.name);

  constructor(
    @InjectQueue(JUDGE_QUEUE_NAME)
    private readonly queue: Queue<JudgeJobData>,
    private readonly prismaService: PrismaService,
    private readonly judgeConfigService: JudgeConfigService,
    private readonly workersService: WorkersService,
    private readonly cmsJobsService: CmsJobsService,
    private readonly fsObjectsService: FsObjectsService,
    private readonly socketsGateway: SocketsGateway,
  ) {}

  /**
   * Queues a Submission in progress for judging, before every newer one still
   * waiting: its priority is its id, starting again from 1 after the largest
   * priority BullMQ takes.
   */
  async enqueue(submissionId: ModelRow<'Submission'>['id']): Promise<void> {
    await this.queue.add(
      JUDGE_JOB_NAME,
      { submissionId },
      {
        ...JUDGE_JOB_OPTIONS,
        jobId: `submission-${submissionId}`,
        priority: ((submissionId - 1) % PRIORITY_LIMIT) + 1,
      },
    );
  }

  /**
   * Queues every Submission in progress again, so that one whose job was lost
   * is still judged. BullMQ ignores those that still have their job, which
   * makes this safe to run on every API instance. A run that an outage holds
   * up skips the next ones.
   */
  @Cron(CronExpression.EVERY_MINUTE, { waitForCompletion: true })
  async enqueueInProgress(): Promise<void> {
    const submissions = await this.prismaService.Submission.where(
      (submission) => submission.status.in(IN_PROGRESS_STATUSES),
    )
      .select('id')
      .all();
    for (const { id } of submissions) await this.enqueue(id);
  }

  /**
   * Judges one Submission from the start. It becomes a Judge error when the CMS
   * Workers fail it, or when anything else fails on its last run; before that,
   * the failure is thrown, so that BullMQ runs the job again. When the API
   * closes, the failure is always thrown: after the last run the cron job
   * queues the Submission again.
   */
  async judge(
    submissionId: ModelRow<'Submission'>['id'],
    isLastRun: boolean,
  ): Promise<void> {
    try {
      const submission = await this.findSubmission(submissionId);
      if (submission) await this.compileAndRun(submission);
    } catch (err) {
      if (err instanceof WorkersClosedError) throw err;
      this.logger.error(
        `Submission ${submissionId}: ${(err as Error).message}`,
      );
      if (!isLastRun && !(err instanceof WorkersError)) throw err;
      await this.saveStatus(submissionId, {
        status: SubmissionStatus.JUDGE_ERROR,
      });
    }
  }

  /**
   * What the Student may see of a saved Result on a test case worth `points`,
   * for `GET /submissions/:id` and the pushed event alike. It has an output
   * only when its digest was kept, which judging does for Sample test cases alone.
   */
  async toResultDto(
    {
      verdict,
      timeMs,
      memoryKb,
      outputDigest,
    }: Pick<
      ModelRow<'Result'>,
      'verdict' | 'timeMs' | 'memoryKb' | 'outputDigest'
    >,
    points: number,
  ): Promise<SubmissionResultDto> {
    return {
      verdict,
      earnedPoints: verdict === Verdict.ACCEPTED ? points : 0,
      timeMs,
      memoryKb,
      output:
        outputDigest === null
          ? null
          : await this.fsObjectsService.readCutText(
              outputDigest,
              MAX_SHOWN_TEXT_BYTES,
            ),
    };
  }

  /** The Submission with its Problem, language and test cases; null when it is finished or deleted. */
  private async findSubmission(
    submissionId: ModelRow<'Submission'>['id'],
  ): Promise<SubmissionToJudge | null> {
    const submission = await this.prismaService.Submission.where({
      id: submissionId,
    })
      .where(({ status }) => status.in(IN_PROGRESS_STATUSES))
      .select('id', 'userId', 'sourceDigest')
      .include('problem', (problem) =>
        problem
          .select('timeLimitMs', 'memoryLimitMb', 'maxScore', 'testsVersion')
          .include('classroom', (classroom) => classroom.select('language'))
          .include('testcases', (testcases) =>
            testcases
              .select(
                'id',
                'position',
                'weight',
                'inputDigest',
                'outputDigest',
                'visibility',
                'timeLimitMs',
                'memoryLimitMb',
              )
              .orderBy((testcase) => testcase.position.asc()),
          ),
      )
      .first();
    if (!submission) return null;
    // Both `!` are required foreign keys; the ORM types every N:1 include as nullable.
    const problem = submission.problem!;
    return {
      ...submission,
      problem: { ...problem, classroom: problem.classroom! },
    };
  }

  /**
   * Compiles the source; on a Compile error saves the compiler's message,
   * otherwise runs every test case and saves the raw score.
   */
  private async compileAndRun(submission: SubmissionToJudge): Promise<void> {
    const { id, sourceDigest, problem } = submission;
    // A run after a failure or an API crash starts over.
    const isStarted = await db.transaction(async (tx) => {
      const updated = await tx.orm.public.Submission.where({ id })
        .where(({ status }) => status.in(IN_PROGRESS_STATUSES))
        .select('id')
        .update({ status: SubmissionStatus.COMPILING });
      if (!updated) return false;
      await tx.orm.public.Result.where({ submissionId: id }).deleteAll();
      return true;
    });
    if (!isStarted) return;
    this.pushStatus(submission, SubmissionStatus.COMPILING);
    const judging: SubmissionJudging = {
      submissionId: id,
      failures: 0,
      error: null,
    };
    const [compiled] =
      await this.workersService.executeJobGroup<CmsCompiledJob>(
        [
          this.cmsJobsService.buildCompilationJob(
            problem.classroom.language,
            sourceDigest,
          ),
        ],
        COMPILATION_REPLY_TIMEOUT_MS,
        judging,
      );
    if (!compiled.compilation_success) {
      await this.saveStatus(id, {
        status: SubmissionStatus.COMPILE_ERROR,
        compilerMessage: this.cmsJobsService.readCompilerMessage(compiled),
      });
      return;
    }
    const isStillInProgress = await this.saveStatus(id, {
      status: SubmissionStatus.JUDGING,
      testsVersion: problem.testsVersion,
    });
    if (!isStillInProgress) return;
    const passedWeights = await this.runTestcases(
      submission,
      compiled.executables,
      judging,
    );
    await this.saveStatus(id, {
      status: SubmissionStatus.DONE,
      rawScore: getPoints(
        problem.maxScore,
        passedWeights.reduce((sum, weight) => sum + weight, 0),
        this.getTotalWeight(problem.testcases),
      ),
    });
  }

  /**
   * Saves a new status, with any other `changes`, then tells the Student.
   * Returns false, with nothing changed, when the Submission is finished or
   * deleted.
   */
  private async saveStatus(
    submissionId: ModelRow<'Submission'>['id'],
    changes: Pick<ModelRow<'Submission'>, 'status'> &
      Partial<ModelRow<'Submission'>>,
  ): Promise<boolean> {
    const submission = await this.prismaService.Submission.where({
      id: submissionId,
    })
      .where(({ status }) => status.in(IN_PROGRESS_STATUSES))
      .select('id', 'userId')
      .update(changes);
    if (!submission) return false;
    this.pushStatus(submission, changes.status);
    return true;
  }

  /** Tells the Student their Submission's new, already saved, status. */
  private pushStatus(
    { id, userId }: Pick<SubmissionToJudge, 'id' | 'userId'>,
    status: SubmissionStatus,
  ): void {
    this.socketsGateway.emitToUser(userId, SUBMISSION_EVENT.STATUS, {
      submissionId: id,
      status,
    } satisfies SubmissionStatusEvent);
  }

  /**
   * Runs the test cases in job groups of the batch size, all at once (the
   * Workers take them as they come free), and returns the weight of each
   * passed test case. A failed group throws only once every group has
   * settled, so no Result is saved after the Submission becomes a Judge error.
   */
  private async runTestcases(
    submission: SubmissionToJudge,
    executables: CmsJobFields['executables'],
    judging: SubmissionJudging,
  ): Promise<number[]> {
    const { testcases } = submission.problem;
    const { batchSize } = this.judgeConfigService;
    const batches = Array.from(
      { length: Math.ceil(testcases.length / batchSize) },
      (_, i) => testcases.slice(i * batchSize, (i + 1) * batchSize),
    );
    const outcomes = await Promise.allSettled(
      batches.map((batch) =>
        this.runBatch(submission, batch, executables, judging),
      ),
    );
    const passedWeights: number[] = [];
    for (const outcome of outcomes) {
      if (outcome.status === 'rejected') throw outcome.reason;
      passedWeights.push(...outcome.value);
    }
    return passedWeights;
  }

  /** Runs one job group of test cases, saving a Result for each and then sending it to the Student. */
  private async runBatch(
    submission: SubmissionToJudge,
    batch: SubmissionToJudge['problem']['testcases'],
    executables: CmsJobFields['executables'],
    judging: SubmissionJudging,
  ): Promise<number[]> {
    const { problem } = submission;
    const jobs = batch.map((testcase) =>
      this.cmsJobsService.buildEvaluationJob(
        problem.classroom.language,
        executables,
        testcase,
        problem,
      ),
    );
    const timeLimitSeconds = jobs.reduce((sum, job) => sum + job.time_limit, 0);
    const evaluated =
      await this.workersService.executeJobGroup<CmsEvaluatedJob>(
        jobs,
        EVALUATION_REPLY_TIME_LIMIT_FACTOR * timeLimitSeconds * MS_PER_SECOND +
          EVALUATION_REPLY_MARGIN_MS,
        judging,
      );
    return Promise.all(
      evaluated.map(async (job, i) => {
        const { id: testcaseId, position, weight } = batch[i];
        const result = this.cmsJobsService.readResult(job);
        await this.prismaService.Result.create({
          submissionId: submission.id,
          testcaseId,
          ...result,
        });
        const points = getPoints(
          problem.maxScore,
          weight,
          this.getTotalWeight(problem.testcases),
        );
        this.socketsGateway.emitToUser(
          submission.userId,
          SUBMISSION_EVENT.RESULT,
          {
            submissionId: submission.id,
            position,
            result: await this.toResultDto(result, points),
          } satisfies SubmissionResultEvent,
        );
        return result.verdict === Verdict.ACCEPTED ? weight : 0;
      }),
    );
  }

  /** The weight of every test case added up. */
  private getTotalWeight(
    testcases: readonly Pick<ModelRow<'Testcase'>, 'weight'>[],
  ): number {
    return testcases.reduce((sum, { weight }) => sum + weight, 0);
  }
}
