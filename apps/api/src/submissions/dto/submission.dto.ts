import type { Submission } from '@repo/lib/submission/submission';
import { SubmissionStatus } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';
import { ProblemClassroomDto } from '@/problems/dto/problem-classroom.dto';
import { SubmissionProblemDto } from './submission-problem.dto';
import { SubmissionTestcaseDto } from './submission-testcase.dto';

/** Response of GET /submissions/:id: one of the caller's Submissions, scored under their current Section's late rules. */
export class SubmissionDto implements Omit<Submission, 'createdAt'> {
  @ApiProperty({ type: 'integer', example: 1 })
  readonly id!: number;

  @ApiProperty({ enum: Object.values(SubmissionStatus) })
  readonly status!: SubmissionStatus;

  @ApiProperty({
    type: String,
    format: 'date-time',
    description: 'When it was sent (server clock).',
  })
  readonly createdAt!: Date;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 80,
    description:
      'The score after the late rules, out of `problem.maxScore`; null unless `DONE`.',
  })
  readonly score!: number | null;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 100,
    description: 'The score before the late rules; null unless `DONE`.',
  })
  readonly rawScore!: number | null;

  @ApiProperty({ description: 'Whether it was sent after the late time.' })
  readonly isLate!: boolean;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'What the compiler printed, cut short; null unless `COMPILE_ERROR`.',
  })
  readonly compilerMessage!: string | null;

  @ApiProperty({
    description:
      'Whether a judge is running right now, whatever the `status`. Without one, a Submission still to be judged waits.',
  })
  readonly hasHealthyWorker!: boolean;

  @ApiProperty({ type: SubmissionProblemDto })
  readonly problem!: SubmissionProblemDto;

  @ApiProperty({ type: ProblemClassroomDto })
  readonly classroom!: ProblemClassroomDto;

  @ApiProperty({
    type: [SubmissionTestcaseDto],
    description: 'Every test case in `position` order, judged or not.',
  })
  readonly testcases!: readonly SubmissionTestcaseDto[];
}
