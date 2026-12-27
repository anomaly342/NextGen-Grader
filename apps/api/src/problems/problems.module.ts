import { Module } from '@nestjs/common';
import { S3Module } from '@/s3/s3.module';
import { ProblemsController } from './problems.controller';
import { ProblemsService } from './problems.service';

/** Problems, their statement PDFs, the caller's scores on them, and whether they take Submissions now. */
@Module({
  imports: [S3Module],
  controllers: [ProblemsController],
  providers: [ProblemsService],
  exports: [ProblemsService],
})
export class ProblemsModule {}
