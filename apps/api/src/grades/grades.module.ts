import { Module } from '@nestjs/common';
import { ProblemsModule } from '@/problems/problems.module';
import { GradesController } from './grades.controller';
import { GradesService } from './grades.service';

/** A Student's grades in a Classroom, from the scores ProblemsService works out. */
@Module({
  imports: [ProblemsModule],
  controllers: [GradesController],
  providers: [GradesService],
})
export class GradesModule {}
