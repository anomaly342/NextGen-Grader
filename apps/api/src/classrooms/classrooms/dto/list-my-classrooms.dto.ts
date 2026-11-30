import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn } from 'class-validator';
import {
  MY_CLASSROOMS_SORTS,
  SORT_ORDERS,
} from '@/classrooms/classrooms/classrooms.constants';
import { PageQueryDto } from './page-query.dto';

/** Query of GET /classrooms. */
export class ListMyClassroomsDto extends PageQueryDto {
  @ApiPropertyOptional({
    enum: MY_CLASSROOMS_SORTS,
    default: 'term',
    description: '`term` is the academic year, then the semester.',
  })
  @IsIn(MY_CLASSROOMS_SORTS)
  readonly sort: (typeof MY_CLASSROOMS_SORTS)[number] = 'term';

  @ApiPropertyOptional({ enum: SORT_ORDERS, default: 'desc' })
  @IsIn(SORT_ORDERS)
  readonly order: (typeof SORT_ORDERS)[number] = 'desc';
}
