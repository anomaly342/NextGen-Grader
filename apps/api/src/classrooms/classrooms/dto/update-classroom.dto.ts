import { PG_INT4_MAX } from '@repo/lib/url/parse-path-id';
import { GradingMode } from '@repo/prisma';
import { ApiPropertyOptional, OmitType, PartialType } from '@nestjs/swagger';
import { IsIn, IsInt, Max, Min, ValidateIf } from 'class-validator';
import { GRADING_POINTS_MIN } from '@/classrooms/classrooms/classrooms.constants';
import { CreateClassroomDto } from './create-classroom.dto';

/** Checks a field only when it is sent, so an explicit `null` is refused. */
const isSent = (_dto: object, value: unknown): boolean => value !== undefined;

/**
 * Body of PATCH /classrooms/:id. A field left out keeps its current value.
 * `null` passes only for the fields that CreateClassroomDto marks optional with
 * `@IsOptional()` (`skipNullProperties: false`); elsewhere it is refused.
 * `language` is left out, so sending it is refused as an unknown field.
 * `gradingMode` and `mandatoryPoints` are declared again because a PATCH has no defaults.
 */
export class UpdateClassroomDto extends PartialType(
  OmitType(CreateClassroomDto, ['language', 'gradingMode', 'mandatoryPoints']),
  { skipNullProperties: false },
) {
  @ApiPropertyOptional({ enum: Object.values(GradingMode) })
  @ValidateIf(isSent)
  @IsIn(Object.values(GradingMode))
  readonly gradingMode?: GradingMode;

  @ApiPropertyOptional({ example: 20, minimum: GRADING_POINTS_MIN })
  @ValidateIf(isSent)
  @IsInt()
  @Min(GRADING_POINTS_MIN)
  @Max(PG_INT4_MAX)
  readonly mandatoryPoints?: number;
}
