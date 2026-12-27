import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import { GRADE_STATUS } from '@repo/lib/classroom/grade-status';
import { GradingMode, ProblemKind, type ModelRow } from '@repo/prisma';
import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '@/prisma/prisma.service';
import { ProblemsService } from '@/problems/problems.service';
import type { GradesDto, OptionalGradeDto } from './dto';

/** What a Student's Best scores add up to under the Classroom's grading mode, worked out at read time (ADR 0008). */
@Injectable()
export class GradesService {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly problemsService: ProblemsService,
  ) {}

  /** `userId`'s shares and total, with every assignment of the Section they come from. */
  async getGrades(
    userId: ModelRow<'User'>['id'],
    classroomId: ModelRow<'Classroom'>['id'],
    sectionNumber: ModelRow<'Section'>['number'],
  ): Promise<GradesDto> {
    const [classroom, assignments] = await Promise.all([
      this.prismaService.Classroom.where({ id: classroomId })
        .select(
          'gradingMode',
          'mandatoryPoints',
          'optionalPoints',
          'optionalTarget',
        )
        .first(),
      this.problemsService.findScoredAssignments(
        userId,
        classroomId,
        sectionNumber,
      ),
    ]);
    if (!classroom) {
      // Deleted since the guard found it.
      throw new NotFoundException({
        code: API_ERROR_CODE.CLASSROOM_NOT_FOUND,
        message: 'Classroom not found',
      });
    }
    // Opened or not; no Try counts as 0.
    let mandatoryBestSum = 0;
    let mandatoryMaxSum = 0;
    let optionalBestSum = 0;
    for (const { problemKind, bestScore, maxScore } of assignments) {
      if (problemKind === ProblemKind.MANDATORY) {
        mandatoryBestSum += bestScore ?? 0;
        mandatoryMaxSum += maxScore;
      } else {
        optionalBestSum += bestScore ?? 0;
      }
    }
    const { gradingMode, mandatoryPoints } = classroom;
    const mandatoryShare = this.getMandatoryShare(
      mandatoryBestSum,
      mandatoryMaxSum,
      mandatoryPoints,
    );
    const optional = this.getOptional(
      optionalBestSum,
      classroom.optionalTarget,
      classroom.optionalPoints,
    );
    const items = assignments.map((assignment) => {
      const { problemId, title, status } = assignment;
      const item = {
        problemKind: assignment.problemKind,
        position: assignment.position,
        maxScore: assignment.maxScore,
        bestScore: assignment.bestScore,
        status,
      };
      // A Student must not learn which Problem it is before it opens.
      if (status === GRADE_STATUS.NOT_OPEN) {
        return { ...item, problemId: null, title: null };
      }
      return { ...item, problemId, title };
    });

    const grades = {
      gradingMode,
      mandatoryPoints,
      mandatoryShare,
      optional,
      items,
    };
    // A bonus comes on top of the Mandatory points, so it makes no total.
    if (!optional || gradingMode === GradingMode.MANDATORY_AND_BONUS) {
      return { ...grades, total: null };
    }
    return { ...grades, total: mandatoryShare + optional.share };
  }

  /** The Mandatory Best scores over their max scores × `mandatoryPoints`; 0 with nothing assigned. */
  private getMandatoryShare(
    bestScoreSum: number,
    maxScoreSum: number,
    mandatoryPoints: number,
  ): number {
    if (maxScoreSum === 0) return 0;
    return (bestScoreSum * mandatoryPoints) / maxScoreSum;
  }

  /** The Optional part, its share the Best scores over `target` × `points`, never above `points`; null in all-mandatory. */
  private getOptional(
    bestScoreSum: number,
    target: number | null,
    points: number | null,
  ): OptionalGradeDto | null {
    if (target === null || points === null) return null;
    const share = Math.min((bestScoreSum * points) / target, points);
    return { points, target, share };
  }
}
