import { Module } from '@nestjs/common';
import { GradesModule } from '@/grades/grades.module';
import { S3Module } from '@/s3/s3.module';
import { TestcasesModule } from '@/testcases/testcases.module';
import { ProblemsController } from './problems.controller';
import { ProblemsService } from './problems.service';

/** Problems, their statement PDFs, who may open them, and whether they take Submissions now. */
@Module({
  imports: [S3Module, GradesModule, TestcasesModule],
  controllers: [ProblemsController],
  providers: [ProblemsService],
  exports: [ProblemsService],
})
export class ProblemsModule {}
