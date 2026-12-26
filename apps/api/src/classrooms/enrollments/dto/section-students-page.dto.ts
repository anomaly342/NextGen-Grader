import { ApiProperty } from '@nestjs/swagger';
import { DEFAULT_PAGE_SIZE } from '@/classrooms/classrooms/classrooms.constants';
import { SectionStudentDto } from './section-student.dto';

/** Response of GET /classrooms/:id/sections/:sectionNumber/students for a ClassroomTeacher: one page of the Section's Students. */
export class SectionStudentsPageDto {
  @ApiProperty({
    type: [SectionStudentDto],
    description: 'Sorted by Display name.',
  })
  readonly items!: readonly SectionStudentDto[];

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
