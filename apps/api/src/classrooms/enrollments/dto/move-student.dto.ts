import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Max, Min } from 'class-validator';
import { PG_INT4_MAX } from '@/prisma/prisma.constants';

/** Body of PATCH /classrooms/:id/students/:userId: the Section the Student moves to. */
export class MoveStudentDto {
  @ApiProperty({ type: 'integer', example: 2 })
  @IsInt()
  @Min(1)
  @Max(PG_INT4_MAX)
  readonly sectionNumber!: number;
}
