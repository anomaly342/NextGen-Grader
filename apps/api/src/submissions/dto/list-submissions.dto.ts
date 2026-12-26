import { PG_INT4_MAX } from '@repo/lib/url/parse-path-id';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, Max, Min } from 'class-validator';

/** Query of GET /problems/:id/submissions. The number arrives as text; `@Type` converts it. */
export class ListSubmissionsDto {
  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    description: 'Only the newest this many; all of them without it.',
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(PG_INT4_MAX)
  readonly limit: number = PG_INT4_MAX;
}
