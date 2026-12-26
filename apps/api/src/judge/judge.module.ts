import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { CmsModule } from '@/cms/cms.module';
import { SocketsModule } from '@/sockets/sockets.module';
import { JudgeConfigService } from './config/config.service';
import { JudgeProcessor } from './judge.processor';
import { JudgeService } from './judge.service';
import { JUDGE_QUEUE_NAME } from './judge.constants';
import { WorkersService } from './workers/workers.service';

/**
 * Judges Submissions on the CMS Workers listed in `JUDGE_VMS` (ADR 0007).
 * Other modules queue a Submission through `JudgeService.enqueue`, and show
 * one with `JudgeService.toResultDto` and `WorkersService.hasHealthyWorker`.
 */
@Module({
  imports: [
    CmsModule,
    SocketsModule,
    BullModule.registerQueue({ name: JUDGE_QUEUE_NAME }),
  ],
  providers: [JudgeConfigService, WorkersService, JudgeService, JudgeProcessor],
  exports: [JudgeService, WorkersService],
})
export class JudgeModule {}
