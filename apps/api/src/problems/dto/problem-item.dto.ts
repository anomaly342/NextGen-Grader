import {
  GRADE_STATUS,
  type GradeStatus,
} from '@repo/lib/classroom/grade-status';
import { ProblemKind, type ModelRow } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';

/** One opened Section assignment, with the caller's Best score and status on it. */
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
    enum: Object.values(GRADE_STATUS),
    description:
      'As on the Grades tab (`GradeItemDto`). Compile errors and Judge errors are not Tries.',
  })
  readonly status!: GradeStatus;
}
