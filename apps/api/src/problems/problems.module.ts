import { Module } from '@nestjs/common';
import { JudgeModule } from '@/judge/judge.module';
import { S3Module } from '@/s3/s3.module';
import { ProblemsController } from './problems.controller';
import { ProblemsService } from './problems.service';

/** Problems, their statement PDFs, and the caller's Submissions and scores on them. */
@Module({
  imports: [S3Module, JudgeModule],
  controllers: [ProblemsController],
  providers: [ProblemsService],
})
export class ProblemsModule {}
