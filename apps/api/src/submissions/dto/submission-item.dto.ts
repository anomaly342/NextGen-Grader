import { SubmissionStatus, type ModelRow } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';

/** One of the caller's Submissions to a Problem, scored under their current Section's late rules. */
export class SubmissionItemDto implements Pick<
  ModelRow<'Submission'>,
  'id' | 'status' | 'createdAt'
> {
  @ApiProperty({ type: 'integer', example: 1 })
  readonly id!: number;

  @ApiProperty({ enum: Object.values(SubmissionStatus) })
  readonly status!: SubmissionStatus;

  @ApiProperty({
    type: String,
    format: 'date-time',
    description: 'When it was sent (server clock).',
  })
  readonly createdAt!: Date;

  @ApiProperty({
    type: Number,
    nullable: true,
    example: 80,
    description:
      'The score after the late rules, out of the Problem’s `maxScore`; null unless `DONE`.',
  })
  readonly score!: number | null;

  @ApiProperty({ description: 'Whether it was sent after the late time.' })
  readonly isLate!: boolean;
}
