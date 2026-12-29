import { GradingMode, type ModelRow } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';
import { GradeItemDto } from './grade-item.dto';
import { OptionalGradeDto } from './optional-grade.dto';

/** Response of GET /classrooms/:id/sections/:sectionNumber/grades. */
export class GradesDto implements Pick<
  ModelRow<'Classroom'>,
  'gradingMode' | 'mandatoryPoints'
> {
  @ApiProperty({ enum: Object.values(GradingMode) })
  readonly gradingMode!: GradingMode;

  @ApiProperty({ type: 'integer', example: 15 })
  readonly mandatoryPoints!: number;

  @ApiProperty({
    type: 'number',
    example: 12,
    description:
      "The caller's share of `mandatoryPoints`: Best scores ÷ max scores of the opened Mandatory Problems; 0 with none opened. It can go down when another one opens. Not rounded.",
  })
  readonly mandatoryShare!: number;

  @ApiProperty({
    type: OptionalGradeDto,
    nullable: true,
    description: 'The Optional (or bonus) part; null in `ALL_MANDATORY`.',
  })
  readonly optional!: OptionalGradeDto | null;

  @ApiProperty({
    type: 'number',
    nullable: true,
    example: 15.2,
    description:
      'Both shares added up; null outside `MANDATORY_AND_OPTIONAL`. Not rounded.',
  })
  readonly total!: number | null;

  @ApiProperty({
    type: [GradeItemDto],
    description:
      'The opened assignments: Mandatory first, then Optional, each in the Teacher’s order.',
  })
  readonly items!: readonly GradeItemDto[];
}
