import { PG_INT4_MAX } from '@repo/lib/url/parse-path-id';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, Min } from 'class-validator';
import { PageQueryDto } from '@/classrooms/classrooms/dto/page-query.dto';

/** Query of GET /classrooms/:id/students. The filters combine. */
export class ListClassroomStudentsDto extends PageQueryDto {
  @ApiPropertyOptional({
    example: '6601012345678',
    default: '',
    description:
      'Part of an email or Display name, in any case. Empty matches every Student.',
  })
  @IsString()
  readonly searchInput: string = '';

  @ApiPropertyOptional({
    type: 'integer',
    minimum: 1,
    example: 1,
    description:
      'Only the Students of this Section. A number the Classroom does not have gives an empty list.',
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(PG_INT4_MAX)
  readonly sectionNumber?: number;
}
