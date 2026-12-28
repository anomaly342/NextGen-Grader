import { Processor, WorkerHost } from '@nestjs/bullmq';
import {
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from '@nestjs/common';
import type { Job } from 'bullmq';
import { JudgeConfigService } from './config/config.service';
import { JudgeService } from './judge.service';
import { JUDGE_QUEUE_NAME } from './judge.constants';
import type { JudgeJobData } from './interfaces';

/**
 * Takes Submissions off the judge queue, as many at once as `JUDGE_VMS` lists
 * CMS Workers. It is a BullMQ queue worker, not a CMS Worker. With no Workers
 * configured it never starts, and Submissions stay queued.
 */
@Processor(JUDGE_QUEUE_NAME, { autorun: false })
export class JudgeProcessor
  extends WorkerHost
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(JudgeProcessor.name);

  constructor(
    private readonly judgeConfigService: JudgeConfigService,
    private readonly judgeService: JudgeService,
  ) {
    super();
  }

  /**
   * Starts the queue worker once `@nestjs/bullmq` has made it (in
   * `onModuleInit`). Concurrency comes from `JUDGE_VMS`, which the
   * decorator cannot read.
   */
  onApplicationBootstrap(): void {
    const { workers } = this.judgeConfigService;
    if (!workers.length) return;
    this.worker.concurrency = workers.length;
    this.worker.run().catch((err: Error) => {
      this.logger.error(`Judge queue worker stopped: ${err.message}`);
    });
  }

  /**
   * Takes no more Submissions once Nest shuts down, and waits for the running
   * jobs, which `WorkersService` ends at the same moment. `@nestjs/bullmq`
   * closes the queue worker later: until then it would take waiting
   * Submissions, and each would lose a run.
   */
  async onModuleDestroy(): Promise<void> {
    await this.worker.close();
  }

  /**
   * Judges the job's Submission. BullMQ counts only failed runs in
   * `attemptsMade`, not the restarts after an API crash.
   */
  async process({
    data,
    attemptsMade,
    opts,
  }: Job<JudgeJobData>): Promise<void> {
    const isLastRun = attemptsMade + 1 >= (opts.attempts ?? 1);
    await this.judgeService.judge(data.submissionId, isLastRun);
  }
}
