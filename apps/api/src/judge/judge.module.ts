import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { CmsModule } from '@/cms/cms.module';
import { JudgeConfigService } from './config/config.service';
import { JudgeProcessor } from './judge.processor';
import { JudgeService } from './judge.service';
import { JUDGE_QUEUE_NAME } from './judge.constants';
import { JudgeWorkersService } from './workers/judge-workers.service';

/**
 * Judges Submissions on the CMS Workers listed in `JUDGE_VMS` (ADR 0007).
 * Other modules queue a Submission through `JudgeService.enqueue`.
 */
@Module({
  imports: [CmsModule, BullModule.registerQueue({ name: JUDGE_QUEUE_NAME })],
  providers: [
    JudgeConfigService,
    JudgeWorkersService,
    JudgeService,
    JudgeProcessor,
  ],
  exports: [JudgeService],
})
export class JudgeModule {}
