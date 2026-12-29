import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { CmsModule } from '@/cms/cms.module';
import { SocketsModule } from '@/sockets/sockets.module';
import { TestcasesModule } from '@/testcases/testcases.module';
import { JudgeConfigService } from './config/config.service';
import { JudgeProcessor } from './judge.processor';
import { JudgeService } from './judge.service';
import { JUDGE_QUEUE_NAME } from './judge.constants';
import { WorkersService } from './workers/workers.service';

/**
 * Judges Submissions on the CMS Workers listed in `JUDGE_VMS` (ADR 0007).
 * Other modules queue a Submission through `JudgeService.enqueue`, and ask
 * `WorkersService.hasHealthyWorker` whether a judge is running.
 */
@Module({
  imports: [
    CmsModule,
    SocketsModule,
    TestcasesModule,
    BullModule.registerQueue({ name: JUDGE_QUEUE_NAME }),
  ],
  providers: [JudgeConfigService, WorkersService, JudgeService, JudgeProcessor],
  exports: [JudgeService, WorkersService],
})
export class JudgeModule {}
