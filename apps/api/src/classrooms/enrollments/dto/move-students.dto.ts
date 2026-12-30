import { PG_INT4_MAX } from '@repo/lib/url/parse-path-id';
import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsInt,
  Max,
  Min,
} from 'class-validator';
import { MAX_STUDENTS_PER_REQUEST } from '@/classrooms/enrollments/enrollments.constants';

/** Body of POST /classrooms/:id/students/move: the Students to move, and the Section they move to. */
export class MoveStudentsDto {
  @ApiProperty({
    type: 'integer',
    isArray: true,
    minimum: 1,
    minItems: 1,
    maxItems: MAX_STUDENTS_PER_REQUEST,
    uniqueItems: true,
    example: [12, 15],
    description: 'User ids of Students of the Classroom.',
  })
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_STUDENTS_PER_REQUEST)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  @Max(PG_INT4_MAX, { each: true })
  readonly userIds!: readonly number[];

  @ApiProperty({ type: 'integer', example: 2 })
  @IsInt()
  @Min(1)
  @Max(PG_INT4_MAX)
  readonly sectionNumber!: number;
}
