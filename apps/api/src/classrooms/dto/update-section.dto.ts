import type { ModelRow } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

/** Body of PATCH /classrooms/:id/sections/:sectionNumber: whether Students can join. */
export class UpdateSectionDto implements Pick<
  ModelRow<'Section'>,
  'joiningOpen'
> {
  @ApiProperty({ example: false })
  @IsBoolean()
  readonly joiningOpen!: boolean;
}
