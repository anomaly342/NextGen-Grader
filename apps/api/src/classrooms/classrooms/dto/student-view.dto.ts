import { Language, Semester, type ModelRow } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';
import { TeacherContactDto } from './teacher-contact.dto';

/** Response of GET /classrooms/:id for an enrolled Student: no Join codes, and nothing that tells who the owner is. */
export class StudentViewDto implements Pick<
  ModelRow<'Classroom'>,
  | 'id'
  | 'courseCode'
  | 'name'
  | 'description'
  | 'academicYear'
  | 'semester'
  | 'language'
  | 'closedAt'
> {
  @ApiProperty({ type: 'integer', example: 1 })
  readonly id!: number;

  @ApiProperty({ example: '010123120' })
  readonly courseCode!: string;

  @ApiProperty({ example: 'Programming Fundamentals' })
  readonly name!: string;

  @ApiProperty({ type: String, nullable: true, example: 'Intro to C++' })
  readonly description!: string | null;

  @ApiProperty({ type: 'integer', example: 2569, description: 'Buddhist Era.' })
  readonly academicYear!: number;

  @ApiProperty({ enum: Object.values(Semester) })
  readonly semester!: Semester;

  @ApiProperty({ enum: Object.values(Language) })
  readonly language!: Language;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'null = open.',
  })
  readonly closedAt!: Date | null;

  @ApiProperty({
    type: 'integer',
    example: 1,
    description: 'The Section the Student is enrolled in.',
  })
  readonly sectionNumber!: number;

  @ApiProperty({
    type: [TeacherContactDto],
    description: 'In the order they joined.',
  })
  readonly classroomTeachers!: readonly TeacherContactDto[];

  @ApiProperty({
    type: [TeacherContactDto],
    description:
      'The Section teachers of that Section, in the order they were added.',
  })
  readonly sectionTeachers!: readonly TeacherContactDto[];
}
