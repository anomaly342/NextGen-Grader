import type { ModelRow } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Max, Min } from 'class-validator';
import { PG_INT4_MAX } from '@/classrooms/classrooms.constants';

/** Body of POST /classrooms/:id/teachers and POST /classrooms/:id/owner: the User to add or hand ownership to. */
export class ClassroomTeacherUserDto implements Pick<
  ModelRow<'ClassroomTeacher'>,
  'userId'
> {
  @ApiProperty({ type: 'integer', example: 3 })
  @IsInt()
  @Min(1)
  @Max(PG_INT4_MAX)
  readonly userId!: number;
}
