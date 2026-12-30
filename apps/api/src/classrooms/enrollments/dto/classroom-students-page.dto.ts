import { ApiProperty } from '@nestjs/swagger';
import { DEFAULT_PAGE_SIZE } from '@/classrooms/classrooms/classrooms.constants';
import { ClassroomStudentDto } from './classroom-student.dto';

/** Response of GET /classrooms/:id/students: one page of the Classroom's Students that match the filters. */
export class ClassroomStudentsPageDto {
  @ApiProperty({
    type: [ClassroomStudentDto],
    description: 'Sorted by Section number, then Display name.',
  })
  readonly items!: readonly ClassroomStudentDto[];

  @ApiProperty({ type: 'integer', example: 1 })
  readonly page!: number;

  @ApiProperty({ type: 'integer', example: DEFAULT_PAGE_SIZE })
  readonly pageSize!: number;

  @ApiProperty({
    type: 'integer',
    example: 1,
    description: 'How many Students match, on every page together.',
  })
  readonly total!: number;
}
