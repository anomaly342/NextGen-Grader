import {
  ACADEMIC_YEAR_MAX,
  ACADEMIC_YEAR_MIN,
  COURSE_CODE_MAX_LENGTH,
  COURSE_CODE_MIN_LENGTH,
  COURSE_CODE_PATTERN,
  GRADING_POINTS_MAX,
  GRADING_POINTS_MIN,
  NOT_BLANK_PATTERN,
} from '@repo/lib/classroom/classroom-rules';
import {
  GradingMode,
  Language,
  Semester,
  type ModelCreateInput,
} from '@repo/prisma';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  Min,
  ValidateIf,
} from 'class-validator';
import {
  DEFAULT_GRADING_MODE,
  DEFAULT_MANDATORY_POINTS,
} from '@/classrooms/classrooms/classrooms.constants';

/**
 * Checks a field only when it is sent. Unlike `@IsOptional()`, an explicit
 * `null` is still checked, so it is refused for a column that cannot be null.
 */
const isSent = (_dto: object, value: unknown): boolean => value !== undefined;

/**
 * Body of POST /classrooms. Fields left out take the column defaults
 * (C++17, All-mandatory, 15 Mandatory points). Each field is checked here on
 * its own; ClassroomsService checks that the settings fit the grading mode.
 * Checked against Classroom's create input; the server sets the owner and creator.
 */
export class CreateClassroomDto implements Omit<
  ModelCreateInput<'Classroom'>,
  'ownerId' | 'createdById'
> {
  @ApiProperty({
    example: '010123120',
    description: `Trimmed and stored uppercase; ${COURSE_CODE_MIN_LENGTH}–${COURSE_CODE_MAX_LENGTH} characters after trimming.`,
  })
  @IsString()
  @Matches(COURSE_CODE_PATTERN, {
    message: `courseCode must be ${COURSE_CODE_MIN_LENGTH}–${COURSE_CODE_MAX_LENGTH} characters after trimming`,
  })
  readonly courseCode!: string;

  @ApiProperty({ example: 'Programming Fundamentals' })
  @IsString()
  @Matches(NOT_BLANK_PATTERN, { message: 'name must not be blank' })
  readonly name!: string;

  @ApiPropertyOptional({ example: 'Intro to C++', nullable: true })
  @IsOptional()
  @IsString()
  readonly description?: string | null;

  @ApiProperty({ example: 2569, description: 'Buddhist Era.' })
  @IsInt()
  @Min(ACADEMIC_YEAR_MIN)
  @Max(ACADEMIC_YEAR_MAX)
  readonly academicYear!: number;

  @ApiProperty({ enum: Object.values(Semester) })
  @IsIn(Object.values(Semester))
  readonly semester!: Semester;

  @ApiPropertyOptional({
    enum: Object.values(Language),
    default: Language.CPP17,
    description: 'Fixed after creation.',
  })
  @ValidateIf(isSent)
  @IsIn(Object.values(Language))
  readonly language?: Language;

  @ApiPropertyOptional({
    enum: Object.values(GradingMode),
    default: DEFAULT_GRADING_MODE,
  })
  @ValidateIf(isSent)
  @IsIn(Object.values(GradingMode))
  readonly gradingMode?: GradingMode;

  @ApiPropertyOptional({
    example: DEFAULT_MANDATORY_POINTS,
    default: DEFAULT_MANDATORY_POINTS,
    minimum: GRADING_POINTS_MIN,
  })
  @ValidateIf(isSent)
  @IsInt()
  @Min(GRADING_POINTS_MIN)
  @Max(GRADING_POINTS_MAX)
  readonly mandatoryPoints?: number;

  @ApiPropertyOptional({
    example: 5,
    minimum: GRADING_POINTS_MIN,
    description:
      'Left out or null in ALL_MANDATORY; required in the other modes.',
  })
  @IsOptional()
  @IsInt()
  @Min(GRADING_POINTS_MIN)
  @Max(GRADING_POINTS_MAX)
  readonly optionalPoints?: number | null;

  @ApiPropertyOptional({
    example: 300,
    minimum: GRADING_POINTS_MIN,
    description:
      'The point total that fills optionalPoints. Left out or null in ALL_MANDATORY; required in the other modes.',
  })
  @IsOptional()
  @IsInt()
  @Min(GRADING_POINTS_MIN)
  @Max(GRADING_POINTS_MAX)
  readonly optionalTarget?: number | null;
}
