import { Module } from '@nestjs/common';
import { JudgeModule } from '@/judge/judge.module';
import { S3Module } from '@/s3/s3.module';
import { ProblemsController } from './problems.controller';
import { ProblemsService } from './problems.service';

/** Problems, their statement PDFs, the caller's scores on them, and submitting to them. */
@Module({
  imports: [S3Module, JudgeModule],
  controllers: [ProblemsController],
  providers: [ProblemsService],
  exports: [ProblemsService],
})
export class ProblemsModule {}
