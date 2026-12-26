import { ApiProperty } from '@nestjs/swagger';
import { IsString } from 'class-validator';
import { PageQueryDto } from './page-query.dto';

/** Query of GET /classrooms/:id/teacher-candidates. */
export class SearchTeacherCandidatesDto extends PageQueryDto {
  @ApiProperty({
    example: 'somsak',
    description:
      'Part of an email or Display name, in any case. Empty matches every candidate.',
  })
  @IsString()
  readonly searchInput!: string;
}
