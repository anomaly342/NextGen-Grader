import { Language, Semester, type ModelRow } from '@repo/prisma';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** One Classroom in the caller's own list; a Student's items also have `sectionNumber`. */
export class MyClassroomDto implements Pick<
  ModelRow<'Classroom'>,
  | 'id'
  | 'courseCode'
  | 'name'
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
    type: String,
    format: 'date-time',
    description:
      'When the caller became a ClassroomTeacher, or got their Enrollment.',
  })
  readonly joinedAt!: Date;

  @ApiPropertyOptional({
    type: 'integer',
    example: 1,
    description:
      "The caller's own Section. Students only; a Teacher's items leave it out.",
  })
  readonly sectionNumber?: ModelRow<'Section'>['number'];
}
