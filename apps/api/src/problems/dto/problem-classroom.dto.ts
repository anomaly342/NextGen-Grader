import { Language, type ModelRow } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';

/** The Classroom a Problem belongs to, as its page needs it. */
export class ProblemClassroomDto implements Pick<
  ModelRow<'Classroom'>,
  'id' | 'name' | 'language'
> {
  @ApiProperty({ type: 'integer', example: 1 })
  readonly id!: number;

  @ApiProperty({ example: 'Programming Fundamentals' })
  readonly name!: string;

  @ApiProperty({
    enum: Object.values(Language),
    description: 'The one language Submissions are written in.',
  })
  readonly language!: Language;

  @ApiProperty({
    type: 'integer',
    example: 1,
    description: "The number of the caller's own Section.",
  })
  readonly sectionNumber!: number;
}
