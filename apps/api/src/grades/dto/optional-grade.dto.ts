import { ApiProperty } from '@nestjs/swagger';

/** The Optional (or bonus) part of a Student's grade. */
export class OptionalGradeDto {
  @ApiProperty({
    type: 'integer',
    example: 5,
    description: 'The most this part is worth (`optionalPoints`).',
  })
  readonly points!: number;

  @ApiProperty({
    type: 'integer',
    example: 300,
    description:
      'The point total of Optional Best scores that fills `points` (`optionalTarget`).',
  })
  readonly target!: number;

  @ApiProperty({
    type: 'number',
    example: 3.2,
    description:
      "The caller's share of `points`: Best scores of the opened Optional Problems ÷ `target`, never above `points`. Not rounded.",
  })
  readonly share!: number;
}
