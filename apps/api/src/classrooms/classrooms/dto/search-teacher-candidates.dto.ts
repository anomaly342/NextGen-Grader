import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsString, Max, Min } from 'class-validator';
import {
  DEFAULT_PAGE_SIZE,
  MAX_PAGE_SIZE,
} from '@/classrooms/classrooms/classrooms.constants';
import { PG_INT4_MAX } from '@/prisma/prisma.constants';

/** Query of GET /classrooms/:id/teacher-candidates. The numbers arrive as text; `@Type` converts them. */
export class SearchTeacherCandidatesDto {
  @ApiProperty({
    example: 'somsak',
    description:
      'Part of an email or Display name, in any case. Empty matches every candidate.',
  })
  @IsString()
  readonly searchInput!: string;

  @ApiPropertyOptional({ type: 'integer', minimum: 1, default: 1 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(PG_INT4_MAX)
  readonly page: number = 1;

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    maximum: MAX_PAGE_SIZE,
    default: DEFAULT_PAGE_SIZE,
  })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE_SIZE)
  readonly pageSize: number = DEFAULT_PAGE_SIZE;
}
