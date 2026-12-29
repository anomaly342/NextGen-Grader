import { Module } from '@nestjs/common';
import { GradesModule } from '@/grades/grades.module';
import { JudgeModule } from '@/judge/judge.module';
import { ProblemsModule } from '@/problems/problems.module';
import { TestcasesModule } from '@/testcases/testcases.module';
import { SubmissionsController } from './submissions.controller';
import { SubmissionsService } from './submissions.service';

/** Submissions for their Student: uploading one, the list for a Problem, and one with its status, score, Results and source. */
@Module({
  imports: [ProblemsModule, GradesModule, TestcasesModule, JudgeModule],
  controllers: [SubmissionsController],
  providers: [SubmissionsService],
})
export class SubmissionsModule {}
