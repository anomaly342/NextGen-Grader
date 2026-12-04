import { ApiProperty } from '@nestjs/swagger';
import { TeacherProfileDto } from './teacher-profile.dto';

/** Response of GET /classrooms/:id/teachers for an enrolled Student: who runs the Classroom and who teaches their Section. */
export class StudentTeachersDto {
  @ApiProperty({
    type: [TeacherProfileDto],
    description: 'In the order they joined.',
  })
  readonly classroomTeachers!: readonly TeacherProfileDto[];

  @ApiProperty({
    type: [TeacherProfileDto],
    description:
      "The Section teachers of the Student's Section, in the order they were added.",
  })
  readonly sectionTeachers!: readonly TeacherProfileDto[];
}
