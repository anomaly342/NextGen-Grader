import { PG_INT4_MAX } from '@repo/lib/url/parse-path-id';
import { ApiProperty } from '@nestjs/swagger';
import { IsInt, Max, Min } from 'class-validator';

/** Body of PATCH /classrooms/:id/students/:userId: the Section the Student moves to. */
export class MoveStudentDto {
  @ApiProperty({ type: 'integer', example: 2 })
  @IsInt()
  @Min(1)
  @Max(PG_INT4_MAX)
  readonly sectionNumber!: number;
}
