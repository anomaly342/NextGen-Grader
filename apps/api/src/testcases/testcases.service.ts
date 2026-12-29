import type { SubmissionResult } from '@repo/lib/submission/submission';
import { TestcaseVisibility, Verdict, type ModelRow } from '@repo/prisma';
import { Injectable } from '@nestjs/common';
import { getPoints } from '@/common/utils/get-points.util';
import { FsObjectsService } from '@/prisma/fs-objects.service';
import { PrismaService } from '@/prisma/prisma.service';
import type { StudentTestcase } from './interfaces';
import { MAX_SHOWN_TEXT_BYTES } from './testcases.constants';

/**
 * Test cases and their Results as a Student may see them. The one place that
 * hides a Hidden test case's data: judging saves what the Student's program
 * printed on every test case, Hidden ones too.
 */
@Injectable()
export class TestcasesService {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly fsObjectsService: FsObjectsService,
  ) {}

  /** Every test case of the Problem in order, each with its share of `maxScore`. */
  async findTestcases(
    problemId: ModelRow<'Problem'>['id'],
    maxScore: ModelRow<'Problem'>['maxScore'],
  ): Promise<StudentTestcase[]> {
    const testcases = await this.prismaService.Testcase.where({ problemId })
      .select(
        'id',
        'position',
        'visibility',
        'weight',
        'timeLimitMs',
        'memoryLimitMb',
        'inputDigest',
        'outputDigest',
      )
      .orderBy((testcase) => testcase.position.asc())
      .all();
    const totalWeight = testcases.reduce((sum, { weight }) => sum + weight, 0);
    return testcases.map(
      ({ weight, inputDigest, outputDigest, ...testcase }) => ({
        ...testcase,
        points: getPoints(maxScore, weight, totalWeight),
        files:
          testcase.visibility === TestcaseVisibility.SAMPLE
            ? { inputDigest, outputDigest }
            : null,
      }),
    );
  }

  /**
   * A saved Result on a test case worth `points`, for `GET /submissions/:id`
   * and the pushed event alike. What the program printed is only in it while
   * the test case is a Sample: it could give a Hidden one's input away.
   */
  async toStudentResult(
    visibility: TestcaseVisibility,
    points: number,
    {
      verdict,
      timeMs,
      memoryKb,
      outputDigest,
    }: Pick<
      ModelRow<'Result'>,
      'verdict' | 'timeMs' | 'memoryKb' | 'outputDigest'
    >,
  ): Promise<SubmissionResult> {
    const isShown =
      visibility === TestcaseVisibility.SAMPLE && outputDigest !== null;
    return {
      verdict,
      earnedPoints: verdict === Verdict.ACCEPTED ? points : 0,
      timeMs,
      memoryKb,
      output: isShown
        ? await this.fsObjectsService.readCutText(
            outputDigest,
            MAX_SHOWN_TEXT_BYTES,
          )
        : null,
    };
  }
}
