import { ApiProperty } from '@nestjs/swagger';
import { SectionStudentDto } from './section-student.dto';

/** One Student of a Classroom as a ClassroomTeacher sees them. */
export class ClassroomStudentDto extends SectionStudentDto {
  @ApiProperty({ type: 'integer', example: 1 })
  readonly sectionNumber!: number;
}
