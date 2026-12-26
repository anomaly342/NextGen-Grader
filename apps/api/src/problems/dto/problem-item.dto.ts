import {
  PROBLEM_PROGRESS,
  type ProblemProgress,
} from '@repo/lib/classroom/problem-progress';
import { ProblemKind, type ModelRow } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';

/** One opened Section assignment, with the caller's Best score and progress on it. */
export class ProblemItemDto
  implements
    Pick<
      ModelRow<'SectionProblem'>,
      'problemId' | 'problemKind' | 'position' | 'lateAfter'
    >,
    Pick<ModelRow<'Problem'>, 'title' | 'maxScore'>
{
  @ApiProperty({ type: 'integer', example: 1 })
  readonly problemId!: number;

  @ApiProperty({ enum: Object.values(ProblemKind) })
  readonly problemKind!: ProblemKind;

  @ApiProperty({
    type: 'integer',
    example: 1,
    description:
      "The Teacher's order within its `problemKind` in this Section.",
  })
  readonly position!: number;

  @ApiProperty({ example: 'Lab 1: Hello, Input and Output' })
  readonly title!: string;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'The late time; null = never late.',
  })
  readonly lateAfter!: Date | null;

  @ApiProperty({ type: 'integer', example: 100 })
  readonly maxScore!: number;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 80,
    description:
      "The highest score of the caller's Tries after the late rules of their current Section; null = no Try.",
  })
  readonly bestScore!: number | null;

  @ApiProperty({
    enum: PROBLEM_PROGRESS,
    description:
      '`SOLVED`: a Try passed every test case, late or not. `TRIED`: at least one Try. Compile errors and Judge errors are not Tries.',
  })
  readonly progress!: ProblemProgress;

  @ApiProperty({
    description:
      '"Solved late": every passing Try was sent after the late time while late Submissions are closed for this Problem, so those Tries score 0. `progress` is still `SOLVED`.',
  })
  readonly isSolvedLate!: boolean;
}
