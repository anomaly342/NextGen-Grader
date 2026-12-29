import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import {
  GRADE_STATUS,
  type GradeStatus,
} from '@repo/lib/classroom/grade-status';
import {
  GradingMode,
  ProblemKind,
  SubmissionStatus,
  Verdict,
  type ModelRow,
} from '@repo/prisma';
import { Injectable, NotFoundException } from '@nestjs/common';
import { ClockService } from '@/clock/clock.service';
import { getPoints } from '@/common/utils/get-points.util';
import { PrismaService } from '@/prisma/prisma.service';
import type { GradesDto } from './dto';
import type { LateRules, ScoredAssignment } from './interfaces';

/**
 * A Student's scores, and what they add up to under the Classroom's grading
 * mode. The one place scores, late, Solved and Tried are worked out (ADR 0008):
 * from Submissions and their Results, under the test cases' weights and the
 * Section's assignment as they are now.
 */
@Injectable()
export class GradesService {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly clockService: ClockService,
  ) {}

  /** `userId`'s shares and total, with the Section's opened assignments they come from. */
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
      this.findScoredAssignments(userId, classroomId, sectionNumber),
    ]);
    if (!classroom) {
      // Deleted since the guard found it.
      throw new NotFoundException({
        code: API_ERROR_CODE.CLASSROOM_NOT_FOUND,
        message: 'Classroom not found',
      });
    }
    const { gradingMode, mandatoryPoints, optionalPoints, optionalTarget } =
      classroom;
    const { mandatoryScore, mandatoryMaxScore, optionalScore } =
      this.sumScores(assignments);
    const items = assignments.map(({ lateAfter: _lateAfter, ...item }) => item);
    const mandatoryShare = this.getMandatoryShare(
      mandatoryScore,
      mandatoryMaxScore,
      mandatoryPoints,
    );
    const grades = { gradingMode, mandatoryPoints, mandatoryShare, items };
    // Both are null in all-mandatory, which has no Optional part.
    if (optionalTarget === null || optionalPoints === null) {
      return { ...grades, optional: null, total: null };
    }
    const optionalShare = this.getOptionalShare(
      optionalScore,
      optionalTarget,
      optionalPoints,
    );
    // A bonus comes on top of the Mandatory points, so it makes no total.
    const hasTotal = gradingMode !== GradingMode.MANDATORY_AND_BONUS;
    return {
      ...grades,
      optional: {
        points: optionalPoints,
        target: optionalTarget,
        share: optionalShare,
      },
      total: hasTotal ? mandatoryShare + optionalShare : null,
    };
  }

  /**
   * The Section's assignments opened by now, Mandatory first, then Optional,
   * each in the Teacher's order, with `userId`'s Best score and status. One
   * that has not opened is never loaded, so it counts nowhere.
   */
  async findScoredAssignments(
    userId: ModelRow<'User'>['id'],
    classroomId: ModelRow<'Classroom'>['id'],
    sectionNumber: ModelRow<'Section'>['number'],
  ): Promise<ScoredAssignment[]> {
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
          .include('testcases', (testcases) => testcases.select('id', 'weight'))
          .include('submissions', (submissions) =>
            submissions
              .select('createdAt')
              .where((submission, { fns }) =>
                fns.and(
                  submission.userId.eq(userId),
                  // Tries only: Compile errors and Judge errors never reach DONE.
                  submission.status.eq(SubmissionStatus.DONE),
                ),
              )
              .include('results', (results) =>
                results.select('testcaseId', 'verdict'),
              ),
          ),
      )
      .orderBy([
        // Stored as text: MANDATORY sorts before OPTIONAL.
        (sectionProblem) => sectionProblem.problemKind.asc(),
        (sectionProblem) => sectionProblem.position.asc(),
      ])
      .all();
    return assignments.map((assignment) => {
      // A required foreign key; the ORM types every N:1 include as nullable.
      const problem = assignment.problem!;
      const tryOutcomes = problem.submissions.map(({ createdAt, results }) => {
        const rawScore = this.getRawScore(
          problem.maxScore,
          problem.testcases,
          results,
        );
        return this.getTryOutcome(assignment, createdAt, rawScore, results);
      });
      const isSolved = tryOutcomes.some((tryOutcome) => tryOutcome.isPassed);
      const bestScore =
        tryOutcomes.length === 0
          ? null
          : Math.max(...tryOutcomes.map((tryOutcome) => tryOutcome.score));
      const bestTries = tryOutcomes.filter(({ score }) => score === bestScore);
      const isSolvedLate =
        isSolved &&
        tryOutcomes.every(
          (tryOutcome) => !tryOutcome.isPassed || tryOutcome.isLateWhileClosed,
        );
      return {
        problemId: assignment.problemId,
        problemKind: assignment.problemKind,
        position: assignment.position,
        title: problem.title,
        lateAfter: assignment.lateAfter,
        maxScore: problem.maxScore,
        bestScore,
        status: this.getGradeStatus({ isSolved, isSolvedLate, bestTries }),
      };
    });
  }

  /** The Best scores added up per `ProblemKind`, no Try being 0, and the max scores of the Mandatory ones. */
  sumScores(assignments: readonly ScoredAssignment[]): {
    mandatoryScore: number;
    mandatoryMaxScore: number;
    optionalScore: number;
  } {
    let mandatoryScore = 0;
    let mandatoryMaxScore = 0;
    let optionalScore = 0;
    for (const { problemKind, bestScore, maxScore } of assignments) {
      if (problemKind === ProblemKind.MANDATORY) {
        mandatoryScore += bestScore ?? 0;
        mandatoryMaxScore += maxScore;
      } else {
        optionalScore += bestScore ?? 0;
      }
    }
    return { mandatoryScore, mandatoryMaxScore, optionalScore };
  }

  /**
   * A judged Submission's score before the late rules: the current weights of
   * the test cases it passed, over all the Problem's. A test case without a
   * Result (added after judging) counts as not passed.
   */
  getRawScore(
    maxScore: ModelRow<'Problem'>['maxScore'],
    testcases: readonly Pick<ModelRow<'Testcase'>, 'id' | 'weight'>[],
    results: readonly Pick<ModelRow<'Result'>, 'testcaseId' | 'verdict'>[],
  ): number {
    const passedTestcaseIds = new Set(
      results
        .filter(({ verdict }) => verdict === Verdict.ACCEPTED)
        .map(({ testcaseId }) => testcaseId),
    );
    let passedWeight = 0;
    let totalWeight = 0;
    for (const { id, weight } of testcases) {
      totalWeight += weight;
      if (passedTestcaseIds.has(id)) passedWeight += weight;
    }
    return getPoints(maxScore, passedWeight, totalWeight);
  }

  /** A Submission's score under the assignment's late rules as they are now (null while it has no raw score), and whether it was late. */
  scoreSubmission(
    assignment: LateRules,
    sentAt: Date,
    rawScore: number | null,
  ): { score: number | null; isLate: boolean } {
    return {
      score:
        rawScore === null
          ? null
          : this.applyLateRules(assignment, sentAt, rawScore),
      isLate: this.isLate(assignment.lateAfter, sentAt),
    };
  }

  /** Whether `sentAt` is after the late time; without one, nothing is late. */
  isLate(
    lateAfter: ModelRow<'SectionProblem'>['lateAfter'],
    sentAt: Date,
  ): boolean {
    return lateAfter !== null && sentAt > lateAfter;
  }

  /** The Mandatory Best scores over their max scores × `mandatoryPoints`; 0 with no Mandatory assignment. */
  private getMandatoryShare(
    mandatoryScore: number,
    mandatoryMaxScore: number,
    mandatoryPoints: number,
  ): number {
    if (mandatoryMaxScore === 0) return 0;
    return (mandatoryScore * mandatoryPoints) / mandatoryMaxScore;
  }

  /** The Optional score over the Optional target × `optionalPoints`, never above `optionalPoints`. */
  private getOptionalShare(
    optionalScore: number,
    optionalTarget: number,
    optionalPoints: number,
  ): number {
    return Math.min(
      (optionalScore * optionalPoints) / optionalTarget,
      optionalPoints,
    );
  }

  /**
   * One Try under the assignment's late rules as they are now. Late: sent
   * after the late time (none = never late); a late Try takes the late penalty,
   * or scores 0 while late Submissions are closed. Passed: at least one Result,
   * all ACCEPTED.
   */
  private getTryOutcome(
    assignment: LateRules,
    sentAt: Date,
    rawScore: number,
    results: readonly Pick<ModelRow<'Result'>, 'verdict'>[],
  ): {
    score: number;
    isLate: boolean;
    isLateWhileClosed: boolean;
    isPassed: boolean;
  } {
    const isLate = this.isLate(assignment.lateAfter, sentAt);
    return {
      score: this.applyLateRules(assignment, sentAt, rawScore),
      isLate,
      isLateWhileClosed: isLate && !assignment.allowLateSubmissions,
      isPassed:
        results.length > 0 &&
        results.every(({ verdict }) => verdict === Verdict.ACCEPTED),
    };
  }

  /** `rawScore` as is when sent in time; late, less the late penalty, or 0 while late Submissions are closed. */
  private applyLateRules(
    assignment: LateRules,
    sentAt: Date,
    rawScore: number,
  ): number {
    if (!this.isLate(assignment.lateAfter, sentAt)) return rawScore;
    if (!assignment.allowLateSubmissions) return 0;
    return (rawScore * (100 - assignment.latePenaltyPct)) / 100;
  }

  /** The first `GRADE_STATUS` that applies; `bestTries` are the Tries that reach the Best score, none without a Try. */
  private getGradeStatus({
    isSolved,
    isSolvedLate,
    bestTries,
  }: {
    readonly isSolved: boolean;
    readonly isSolvedLate: boolean;
    readonly bestTries: readonly {
      readonly isLate: boolean;
      readonly isLateWhileClosed: boolean;
    }[];
  }): GradeStatus {
    if (bestTries.length === 0) return GRADE_STATUS.NOT_TRIED;
    if (isSolvedLate) return GRADE_STATUS.SOLVED_LATE;
    // Such a Try scores 0, so the Best score is 0, even beside an on-time 0.
    if (bestTries.some((bestTry) => bestTry.isLateWhileClosed)) {
      return GRADE_STATUS.LATE_NOT_COUNTED;
    }
    if (bestTries.every((bestTry) => bestTry.isLate)) {
      return isSolved
        ? GRADE_STATUS.SOLVED_LATE_COUNTED
        : GRADE_STATUS.TRIED_LATE_COUNTED;
    }
    return isSolved ? GRADE_STATUS.SOLVED : GRADE_STATUS.TRIED;
  }
}
