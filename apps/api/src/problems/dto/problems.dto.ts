import { GradingMode, type ModelRow } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';
import { ProblemItemDto } from './problem-item.dto';

/** Response of GET /classrooms/:id/sections/:sectionNumber/problems. */
export class ProblemsDto implements Pick<
  ModelRow<'Classroom'>,
  'gradingMode' | 'optionalTarget'
> {
  @ApiProperty({ enum: Object.values(GradingMode) })
  readonly gradingMode!: GradingMode;

  @ApiProperty({
    type: 'integer',
    nullable: true,
    example: 300,
    description:
      'The `optionalScore` that fills the Optional points; null in `ALL_MANDATORY`.',
  })
  readonly optionalTarget!: number | null;

  @ApiProperty({
    type: 'number',
    nullable: true,
    example: 120,
    description:
      "The caller's Best scores on the opened Optional Problems added up, in full even above `optionalTarget`; null when `optionalTarget` is null.",
  })
  readonly optionalScore!: number | null;

  @ApiProperty({
    type: [ProblemItemDto],
    description:
      'The opened assignments: Mandatory first, then Optional, each in the Teacher’s order.',
  })
  readonly items!: readonly ProblemItemDto[];
}
