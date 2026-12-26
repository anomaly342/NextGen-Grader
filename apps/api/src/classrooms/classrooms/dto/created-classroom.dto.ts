import type { ModelRow } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';

/** Response of POST /classrooms: the new Classroom's id. */
export class CreatedClassroomDto implements Pick<ModelRow<'Classroom'>, 'id'> {
  @ApiProperty({ type: 'integer', example: 1 })
  readonly id!: number;
}
