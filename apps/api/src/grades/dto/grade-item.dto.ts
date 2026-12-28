import {
  GRADE_STATUS,
  type GradeStatus,
} from '@repo/lib/classroom/grade-status';
import { ProblemKind, type ModelRow } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';

/** One of the Section's opened assignments, with the caller's Best score on it. */
export class GradeItemDto
  implements
    Pick<ModelRow<'SectionProblem'>, 'problemId' | 'problemKind' | 'position'>,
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

  @ApiProperty({ type: 'integer', example: 100 })
  readonly maxScore!: number;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 80,
    description:
      "The highest score of the caller's Tries after the late rules of their current Section; null = no Try, which counts as 0 in the share.",
  })
  readonly bestScore!: number | null;

  @ApiProperty({
    enum: Object.values(GRADE_STATUS),
    description:
      'Solved: a Try passed every test case. `SOLVED_LATE`: solved only by late work, which scores 0 because late Submissions are closed. `LATE_NOT_COUNTED`: not solved, and 0 because late Submissions are closed. `SOLVED_LATE_COUNTED`, `TRIED_LATE_COUNTED`: solved or not, and the Best score comes from late work, less the late penalty. Otherwise `SOLVED`, `TRIED` or `NOT_TRIED`.',
  })
  readonly status!: GradeStatus;
}
