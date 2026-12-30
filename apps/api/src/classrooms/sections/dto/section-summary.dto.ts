import type { ModelRow } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';

/** One Section as the ClassroomTeacher view of a Classroom names it; its details are in `SectionDto`. */
export class SectionSummaryDto implements Pick<
  ModelRow<'Section'>,
  'id' | 'number'
> {
  @ApiProperty({ type: 'integer', example: 1 })
  readonly id!: number;

  @ApiProperty({ type: 'integer', example: 1 })
  readonly number!: number;
}
