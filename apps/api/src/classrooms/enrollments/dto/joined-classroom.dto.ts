import type { ModelRow } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';

/** Response of POST /classrooms/join: where the Student is now. */
export class JoinedClassroomDto implements Pick<
  ModelRow<'Enrollment'>,
  'classroomId'
> {
  @ApiProperty({ type: 'integer', example: 1 })
  readonly classroomId!: number;

  @ApiProperty({ type: 'integer', example: 1 })
  readonly sectionNumber!: number;
}
