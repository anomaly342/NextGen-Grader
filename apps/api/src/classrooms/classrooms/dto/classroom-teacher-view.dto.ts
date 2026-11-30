import { GradingMode, Language, Semester, type ModelRow } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';
import { SectionSummaryDto } from '@/classrooms/sections/dto/section-summary.dto';
import { ClassroomTeacherDto } from './classroom-teacher.dto';

/** Response of GET /classrooms/:id for a ClassroomTeacher: every Classroom field, the ClassroomTeachers and the Sections. */
export class ClassroomTeacherViewDto implements Pick<
  ModelRow<'Classroom'>,
  | 'id'
  | 'courseCode'
  | 'name'
  | 'description'
  | 'academicYear'
  | 'semester'
  | 'language'
  | 'gradingMode'
  | 'mandatoryPoints'
  | 'optionalPoints'
  | 'optionalTarget'
  | 'closedAt'
  | 'createdAt'
  | 'ownerId'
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

  @ApiProperty({ enum: Object.values(GradingMode) })
  readonly gradingMode!: GradingMode;

  @ApiProperty({ type: 'integer', example: 15 })
  readonly mandatoryPoints!: number;

  @ApiProperty({ type: 'integer', nullable: true, example: null })
  readonly optionalPoints!: number | null;

  @ApiProperty({ type: 'integer', nullable: true, example: null })
  readonly optionalTarget!: number | null;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'null = open.',
  })
  readonly closedAt!: Date | null;

  @ApiProperty({ type: String, format: 'date-time' })
  readonly createdAt!: Date;

  @ApiProperty({
    type: 'integer',
    example: 3,
    description: 'The `userId` of the Classroom owner.',
  })
  readonly ownerId!: number;

  @ApiProperty({
    type: [ClassroomTeacherDto],
    description: 'In the order they joined.',
  })
  readonly classroomTeachers!: readonly ClassroomTeacherDto[];

  @ApiProperty({ type: [SectionSummaryDto], description: 'By Section number.' })
  readonly sections!: readonly SectionSummaryDto[];
}
