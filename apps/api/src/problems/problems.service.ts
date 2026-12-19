import {
  ProblemKind,
  SubmissionStatus,
  Verdict,
  type ModelRow,
} from '@repo/prisma';
import { Injectable } from '@nestjs/common';
import { ClockService } from '@/clock/clock.service';
import { PrismaService } from '@/prisma/prisma.service';
import type { ProblemItemDto, ProblemsDto } from './dto';
import type { ProblemProgress } from '@repo/lib/classroom/problem-progress';

/**
 * A Section's assignments with the caller's scores. The one place Best score,
 * late, Solved and Tried are worked out (ADR 0008): from Submissions, under
 * the Section's assignment as it is now.
 */
@Injectable()
export class ProblemsService {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly clockService: ClockService,
  ) {}

  /** The Section's opened assignments in the Teacher's order, with `userId`'s scores, and the Classroom's grading mode. */
  async listProblems(
    userId: ModelRow<'User'>['id'],
    classroomId: ModelRow<'Classroom'>['id'],
    sectionNumber: ModelRow<'Section'>['number'],
  ): Promise<ProblemsDto> {
    const [classroom, items] = await Promise.all([
      this.prismaService.Classroom.where({ id: classroomId })
        .select('gradingMode', 'optionalTarget')
        .first(),
      this.findScoredAssignments(userId, classroomId, sectionNumber),
    ]);
    // The guard found the Classroom; a delete since then leaves an empty list.
    const { gradingMode, optionalTarget } = classroom!;
    return {
      gradingMode,
      optionalTarget,
      optionalPoints: this.getOptionalPoints(items, optionalTarget),
      items,
    };
  }

  /**
   * The opened assignments of the Section, Mandatory first, then Optional,
   * each in the Teacher's order, with `userId`'s Best score and progress.
   */
  private async findScoredAssignments(
    userId: ModelRow<'User'>['id'],
    classroomId: ModelRow<'Classroom'>['id'],
    sectionNumber: ModelRow<'Section'>['number'],
  ): Promise<ProblemItemDto[]> {
    const assignments = await this.prismaService.SectionProblem.select(
      'problemId',
      'problemKind',
      'position',
      'lateAfter',
      'allowLateSubmissions',
      'latePenaltyPct',
    )
      .where((sectionProblem, { fns }) =>
        fns.and(
          sectionProblem.classroomId.eq(classroomId),
          sectionProblem.section.some(({ number }) => number.eq(sectionNumber)),
          sectionProblem.opensAt.lte(this.clockService.now()),
        ),
      )
      .include('problem', (problem) =>
        problem
          .select('title', 'maxScore')
          .include('submissions', (submissions) =>
            submissions
              .select('createdAt', 'rawScore')
              .where((submission, { fns }) =>
                fns.and(
                  submission.userId.eq(userId),
                  // Tries only: Compile errors and Judge errors never reach DONE.
                  submission.status.eq(SubmissionStatus.DONE),
                ),
              )
              .include('results', (results) =>
                results.combine({
                  total: results.count(),
                  notAccepted: results
                    .where((result) => result.verdict.neq(Verdict.ACCEPTED))
                    .count(),
                }),
              ),
          ),
      )
      .orderBy((sectionProblem) => sectionProblem.position.asc())
      .all();
    const items = assignments.map((assignment) => {
      // A required foreign key; the ORM types every N:1 include as nullable.
      const problem = assignment.problem!;
      const tryOutcomes = problem.submissions.map((submission) =>
        this.getTryOutcome(assignment, submission),
      );
      const isSolved = tryOutcomes.some((tryOutcome) => tryOutcome.isPassed);
      const bestScore =
        tryOutcomes.length === 0
          ? null
          : Math.max(...tryOutcomes.map((tryOutcome) => tryOutcome.score));
      return {
        problemId: assignment.problemId,
        problemKind: assignment.problemKind,
        position: assignment.position,
        title: problem.title,
        lateAfter: assignment.lateAfter,
        maxScore: problem.maxScore,
        bestScore,
        progress: this.getProgress(isSolved, bestScore),
        isSolvedLate:
          isSolved &&
          tryOutcomes.every(
            (tryOutcome) =>
              !tryOutcome.isPassed || tryOutcome.isLateWhileClosed,
          ),
      };
    });
    return [
      ...items.filter((item) => item.problemKind === ProblemKind.MANDATORY),
      ...items.filter((item) => item.problemKind === ProblemKind.OPTIONAL),
    ];
  }

  /**
   * One Try under the assignment's late rules as they are now. Late: sent
   * after the late time (none = never late); a late Try takes the late penalty,
   * or scores 0 while late Submissions are closed. Passed: at least one Result,
   * all ACCEPTED.
   */
  private getTryOutcome(
    assignment: Pick<
      ModelRow<'SectionProblem'>,
      'lateAfter' | 'allowLateSubmissions' | 'latePenaltyPct'
    >,
    submission: Pick<ModelRow<'Submission'>, 'createdAt' | 'rawScore'> & {
      results: { total: number; notAccepted: number };
    },
  ): { score: number; isLateWhileClosed: boolean; isPassed: boolean } {
    const { lateAfter, allowLateSubmissions, latePenaltyPct } = assignment;
    // A DONE Submission always has its raw score.
    const rawScore = submission.rawScore ?? 0;
    const isLate = lateAfter !== null && submission.createdAt > lateAfter;
    const isPassed =
      submission.results.total > 0 && submission.results.notAccepted === 0;
    if (!isLate) return { score: rawScore, isLateWhileClosed: false, isPassed };
    if (!allowLateSubmissions)
      return { score: 0, isLateWhileClosed: true, isPassed };
    return {
      score: (rawScore * (100 - latePenaltyPct)) / 100,
      isLateWhileClosed: false,
      isPassed,
    };
  }

  /** The Optional Best scores added up, capped at the Optional target; null without one. */
  private getOptionalPoints(
    items: readonly ProblemItemDto[],
    optionalTarget: number | null,
  ): number | null {
    if (optionalTarget === null) return null;
    const total = items
      .filter((item) => item.problemKind === ProblemKind.OPTIONAL)
      .reduce((sum, item) => sum + (item.bestScore ?? 0), 0);
    return Math.min(total, optionalTarget);
  }

  /** Solved, Tried (a Best score means at least one Try) or Not tried. */
  private getProgress(
    isSolved: boolean,
    bestScore: number | null,
  ): ProblemProgress {
    if (isSolved) return 'SOLVED';
    return bestScore === null ? 'NOT_TRIED' : 'TRIED';
  }
}
