import type { SubmissionResult } from '@repo/lib/submission/submission';
import { Verdict } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';
import { CutTextDto } from './cut-text.dto';

/** How a Submission did on one test case. */
export class SubmissionResultDto implements SubmissionResult {
  @ApiProperty({ enum: Object.values(Verdict) })
  readonly verdict!: Verdict;

  @ApiProperty({
    type: Number,
    example: 10,
    description: "The test case's points when `ACCEPTED`, else 0.",
  })
  readonly earnedPoints!: number;

  @ApiProperty({ type: 'integer', example: 12, description: 'CPU time.' })
  readonly timeMs!: number;

  @ApiProperty({ type: 'integer', example: 3277, description: 'Peak memory.' })
  readonly memoryKb!: number;

  @ApiProperty({
    type: CutTextDto,
    nullable: true,
    description:
      'What the program printed. Sample test cases only; null for a Hidden one, or when no output was kept.',
  })
  readonly output!: CutTextDto | null;
}
