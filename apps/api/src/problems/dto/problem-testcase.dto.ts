import { TestcaseVisibility, type ModelRow } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';

/** One test case as a Student sees it with the statement: a Hidden one carries no data. */
export class ProblemTestcaseDto implements Pick<
  ModelRow<'Testcase'>,
  'position' | 'visibility' | 'timeLimitMs' | 'memoryLimitMb'
> {
  @ApiProperty({ type: 'integer', example: 1 })
  readonly position!: number;

  @ApiProperty({ enum: Object.values(TestcaseVisibility) })
  readonly visibility!: TestcaseVisibility;

  @ApiProperty({
    type: Number,
    example: 10,
    description:
      'Its share of `maxScore` by weight; 0 = judged but not scored. May be a fraction.',
  })
  readonly points!: number;

  @ApiProperty({
    type: 'integer',
    nullable: true,
    example: null,
    description: "Its own time limit; null = the Problem's.",
  })
  readonly timeLimitMs!: number | null;

  @ApiProperty({
    type: 'integer',
    nullable: true,
    example: null,
    description: "Its own memory limit; null = the Problem's.",
  })
  readonly memoryLimitMb!: number | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: '1 2\n',
    description: 'Sample test cases only; null for a Hidden one.',
  })
  readonly input!: string | null;

  @ApiProperty({
    type: String,
    nullable: true,
    example: '3\n',
    description:
      'The expected output. Sample test cases only; null for a Hidden one.',
  })
  readonly output!: string | null;
}
