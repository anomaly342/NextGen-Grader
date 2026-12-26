import {
  SUBMIT_STATUS,
  type SubmitStatus,
} from '@repo/lib/classroom/submit-status';
import { ProblemKind, type ModelRow } from '@repo/prisma';
import { ApiProperty } from '@nestjs/swagger';
import { ProblemClassroomDto } from './problem-classroom.dto';
import { ProblemTestcaseDto } from './problem-testcase.dto';

/** Response of GET /problems/:id: the Problem under the caller's Section assignment. */
export class ProblemDto
  implements
    Pick<
      ModelRow<'Problem'>,
      | 'id'
      | 'title'
      | 'statement'
      | 'statementPdfSha1s'
      | 'timeLimitMs'
      | 'memoryLimitMb'
      | 'maxScore'
    >,
    Pick<
      ModelRow<'SectionProblem'>,
      'problemKind' | 'lateAfter' | 'allowLateSubmissions' | 'latePenaltyPct'
    >
{
  @ApiProperty({ type: 'integer', example: 1 })
  readonly id!: number;

  @ApiProperty({ example: 'Shortest Path on a Grid' })
  readonly title!: string;

  @ApiProperty({
    type: String,
    nullable: true,
    description:
      'Markdown (GitHub-flavoured, KaTeX math); null = the statement is only PDFs.',
  })
  readonly statement!: string | null;

  @ApiProperty({
    type: [String],
    example: ['2fd4e1c67a2d28fced849ee1bb76e7391b93eb12'],
    description:
      'The statement PDFs in order, each opened at `statement-pdfs/<sha1>`.',
  })
  readonly statementPdfSha1s!: ModelRow<'Problem'>['statementPdfSha1s'];

  @ApiProperty({ type: 'integer', example: 1000 })
  readonly timeLimitMs!: number;

  @ApiProperty({ type: 'integer', example: 256 })
  readonly memoryLimitMb!: number;

  @ApiProperty({ type: 'integer', example: 100 })
  readonly maxScore!: number;

  @ApiProperty({ enum: Object.values(ProblemKind) })
  readonly problemKind!: ProblemKind;

  @ApiProperty({
    type: String,
    format: 'date-time',
    nullable: true,
    description: 'The late time; null = never late.',
  })
  readonly lateAfter!: Date | null;

  @ApiProperty({
    description: 'Whether Submissions are accepted after the late time.',
  })
  readonly allowLateSubmissions!: boolean;

  @ApiProperty({
    type: 'integer',
    example: 20,
    description: "Percent taken off a late Submission's score.",
  })
  readonly latePenaltyPct!: number;

  @ApiProperty({
    enum: Object.values(SUBMIT_STATUS),
    description:
      'Whether the caller can submit now (server clock), whatever the file. Any value but `OPEN` is the code a Submission is refused with.',
  })
  readonly submitStatus!: SubmitStatus;

  @ApiProperty({ type: ProblemClassroomDto })
  readonly classroom!: ProblemClassroomDto;

  @ApiProperty({
    type: [ProblemTestcaseDto],
    description: 'Every test case in `position` order.',
  })
  readonly testcases!: readonly ProblemTestcaseDto[];
}
