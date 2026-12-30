import { ApiProperty } from '@nestjs/swagger';
import { DEFAULT_PAGE_SIZE } from '@/classrooms/classrooms/classrooms.constants';
import { ClassmateDto } from './classmate.dto';

/** Response of GET /classrooms/:id/sections/:sectionNumber/students: one page of the Student's own Section. */
export class ClassmatesPageDto {
  @ApiProperty({
    type: [ClassmateDto],
    description: 'Sorted by Display name; the caller is one of them.',
  })
  readonly items!: readonly ClassmateDto[];

  @ApiProperty({ type: 'integer', example: 1 })
  readonly page!: number;

  @ApiProperty({ type: 'integer', example: DEFAULT_PAGE_SIZE })
  readonly pageSize!: number;

  @ApiProperty({
    type: 'integer',
    example: 1,
    description: 'How many Students there are, on every page together.',
  })
  readonly total!: number;
}
