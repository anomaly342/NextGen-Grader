import {
  GRADE_STATUS,
  type GradeStatus,
} from '@repo/lib/classroom/grade-status';
import { ProblemKind, type ModelRow } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';

/** One of the Section's assignments, opened or not, with the caller's Best score on it. */
export class GradeItemDto
  implements
    Pick<ModelRow<'SectionProblem'>, 'problemKind' | 'position'>,
    Pick<ModelRow<'Problem'>, 'maxScore'>
{
  @ApiProperty({
    type: 'integer',
    nullable: true,
    example: 1,
    description: 'null until it opens (server clock).',
  })
  readonly problemId!: number | null;

  @ApiProperty({ enum: Object.values(ProblemKind) })
  readonly problemKind!: ProblemKind;

  @ApiProperty({
    type: 'integer',
    example: 1,
    description:
      "The Teacher's order within its `problemKind` in this Section.",
  })
  readonly position!: number;

  @ApiProperty({
    type: String,
    nullable: true,
    example: 'Lab 1: Hello, Input and Output',
    description: 'null until it opens (server clock).',
  })
  readonly title!: string | null;

  @ApiProperty({ type: 'integer', example: 100 })
  readonly maxScore!: number;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 80,
    description:
      "The highest score of the caller's Tries after the late rules of their current Section; null = no Try. Counts in the share, opened or not.",
  })
  readonly bestScore!: number | null;

  @ApiProperty({
    enum: Object.values(GRADE_STATUS),
    description:
      '`NOT_OPEN`: not opened yet (server clock). `SOLVED_LATE`: solved only by late work, which scores 0 because late Submissions are closed. `LATE_NOT_COUNTED`: not solved, and 0 because late Submissions are closed. `LATE_COUNTED`: the Best score comes from late work, less the late penalty. Otherwise `SOLVED`, `TRIED` or `NOT_TRIED`.',
  })
  readonly status!: GradeStatus;
}
