import { ApiProperty } from '@nestjs/swagger';
import { DEFAULT_PAGE_SIZE } from '@/classrooms/classrooms/classrooms.constants';
import { TeacherCandidateDto } from './teacher-candidate.dto';

/** Response of GET /classrooms/:id/teacher-candidates: one page of candidates. */
export class TeacherCandidatesPageDto {
  @ApiProperty({
    type: [TeacherCandidateDto],
    description: 'Sorted by Display name.',
  })
  readonly items!: readonly TeacherCandidateDto[];

  @ApiProperty({ type: 'integer', example: 1 })
  readonly page!: number;

  @ApiProperty({ type: 'integer', example: DEFAULT_PAGE_SIZE })
  readonly pageSize!: number;

  @ApiProperty({
    type: 'integer',
    example: 1,
    description: 'How many candidates match, on every page together.',
  })
  readonly total!: number;
}
