import type { Submission } from '@repo/lib/submission/submission';
import { ApiProperty } from '@nestjs/swagger';

/** The Problem a Submission was sent to, with the late rules of the caller's current Section. */
export class SubmissionProblemDto implements Readonly<Submission['problem']> {
  @ApiProperty({ type: 'integer', example: 1 })
  readonly id!: number;

  @ApiProperty({ example: 'A + B' })
  readonly title!: string;

  @ApiProperty({ type: 'integer', example: 100 })
  readonly maxScore!: number;

  @ApiProperty({ type: 'integer', example: 1000 })
  readonly timeLimitMs!: number;

  @ApiProperty({ type: 'integer', example: 256 })
  readonly memoryLimitMb!: number;

  @ApiProperty({
    description: 'false = a late Submission scores 0.',
  })
  readonly allowLateSubmissions!: boolean;

  @ApiProperty({
    type: 'integer',
    example: 20,
    description: "Percent taken off a late Submission's score.",
  })
  readonly latePenaltyPct!: number;
}
