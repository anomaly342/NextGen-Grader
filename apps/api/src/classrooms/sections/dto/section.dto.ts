import type { ModelRow } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';
import { ClassroomTeacherDto } from '@/classrooms/classrooms/dto/classroom-teacher.dto';

/** One Section as a ClassroomTeacher sees it. */
export class SectionDto implements Pick<
  ModelRow<'Section'>,
  'id' | 'number' | 'joinCode' | 'joiningOpen'
> {
  @ApiProperty({ type: 'integer', example: 1 })
  readonly id!: number;

  @ApiProperty({ type: 'integer', example: 1 })
  readonly number!: number;

  @ApiProperty({
    example: 'K7MPQ',
    description: 'Five characters, unique across every Section.',
  })
  readonly joinCode!: string;

  @ApiProperty({ description: 'false = Students cannot join this Section.' })
  readonly joiningOpen!: boolean;

  @ApiProperty({ type: 'integer', example: 0 })
  readonly studentCount!: number;

  @ApiProperty({
    type: [ClassroomTeacherDto],
    description: 'In the order they were added.',
  })
  readonly sectionTeachers!: readonly ClassroomTeacherDto[];
}
