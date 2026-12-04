import { ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, type TransformFnParams } from 'class-transformer';
import { IsBoolean, IsIn } from 'class-validator';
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

  @ApiPropertyOptional({
    type: 'boolean',
    default: true,
    description:
      '`false` leaves Closed classrooms out of `items` and `total`. Only `true` or `false`.',
  })
  // Parsed by hand: `Boolean('false')` is `true`. Any other text stays as sent, for `@IsBoolean` to refuse.
  @Transform(({ value }: TransformFnParams): unknown => {
    if (value === 'true') return true;
    if (value === 'false') return false;
    return value;
  })
  @IsBoolean()
  readonly includeClosed: boolean = true;
}
