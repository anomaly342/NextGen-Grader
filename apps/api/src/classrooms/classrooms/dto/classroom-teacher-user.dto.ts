import type { ModelRow } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Max, Min } from 'class-validator';
import { PG_INT4_MAX } from '@/prisma/prisma.constants';

/** Body of POST /classrooms/:id/teachers, POST /classrooms/:id/owner and POST /classrooms/:id/sections/:sectionNumber/teachers: the User to add, hand ownership to or list. */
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
