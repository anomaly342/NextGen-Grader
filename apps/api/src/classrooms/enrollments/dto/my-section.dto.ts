import { ApiProperty } from '@nestjs/swagger';

/** Response of GET /classrooms/:id/my-section: which Section the Student is in. */
export class MySectionDto {
  @ApiProperty({ type: 'integer', example: 2 })
  readonly sectionNumber!: number;
}
