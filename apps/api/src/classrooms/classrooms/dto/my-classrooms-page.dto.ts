import { ApiProperty } from '@nestjs/swagger';
import { DEFAULT_PAGE_SIZE } from '@/classrooms/classrooms/classrooms.constants';
import { MyClassroomDto } from './my-classroom.dto';

/** Response of GET /classrooms: one page of the caller's own Classrooms. */
export class MyClassroomsPageDto {
  @ApiProperty({
    type: [MyClassroomDto],
    description: 'Sorted as the query asks.',
  })
  readonly items!: readonly MyClassroomDto[];

  @ApiProperty({ type: 'integer', example: 1 })
  readonly page!: number;

  @ApiProperty({ type: 'integer', example: DEFAULT_PAGE_SIZE })
  readonly pageSize!: number;

  @ApiProperty({
    type: 'integer',
    example: 1,
    description: 'How many Classrooms the caller has, on every page together.',
  })
  readonly total!: number;
}
