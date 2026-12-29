import type { SubmissionTestcase } from '@repo/lib/submission/submission';
import { TestcaseVisibility } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';
import { CutTextDto } from './cut-text.dto';
import { SubmissionResultDto } from './submission-result.dto';

/** One test case of a Submission: a Hidden one never carries its data or the program's output. */
export class SubmissionTestcaseDto implements SubmissionTestcase {
  @ApiProperty({ type: 'integer', example: 1 })
  readonly position!: number;

  @ApiProperty({ enum: Object.values(TestcaseVisibility) })
  readonly visibility!: TestcaseVisibility;

  @ApiProperty({
    type: Number,
    example: 10,
    description: 'Its share of `maxScore` by weight. May be a fraction.',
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
    type: CutTextDto,
    nullable: true,
    description: 'Sample test cases only; null for a Hidden one.',
  })
  readonly input!: CutTextDto | null;

  @ApiProperty({
    type: CutTextDto,
    nullable: true,
    description:
      "The expected output, not the program's (`result.output`). Sample test cases only; null for a Hidden one.",
  })
  readonly output!: CutTextDto | null;

  @ApiProperty({
    type: SubmissionResultDto,
    nullable: true,
    description:
      'null until it is judged, and for good when a Judge error left it out.',
  })
  readonly result!: SubmissionResultDto | null;
}
