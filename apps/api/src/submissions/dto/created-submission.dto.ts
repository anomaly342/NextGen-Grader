import type { ModelRow } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';

/** Response of POST /problems/:id/submissions: the new Submission's id. */
export class CreatedSubmissionDto implements Pick<
  ModelRow<'Submission'>,
  'id'
> {
  @ApiProperty({ type: 'integer', example: 1 })
  readonly id!: number;
}
