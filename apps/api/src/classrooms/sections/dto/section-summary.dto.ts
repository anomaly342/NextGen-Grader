import type { ModelRow } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';

/** One Section in a Classroom's list; its details are on its own route. */
export class SectionSummaryDto implements Pick<
  ModelRow<'Section'>,
  'id' | 'number'
> {
  @ApiProperty({ type: 'integer', example: 1 })
  readonly id!: number;

  @ApiProperty({ type: 'integer', example: 1 })
  readonly number!: number;
}
