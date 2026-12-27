import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import {
  hasPublicMainClass,
  isSourceFileName,
  MAX_SOURCE_FILE_BYTES,
} from '@repo/lib/classroom/source-file';
import {
  Language,
  ProblemKind,
  SubmissionStatus,
  TestcaseVisibility,
  Verdict,
  db,
  type ModelRow,
} from '@repo/prisma';
import {
  ConflictException,
  Injectable,
  NotFoundException,
  PayloadTooLargeException,
  StreamableFile,
  UnprocessableEntityException,
  UnsupportedMediaTypeException,
} from '@nestjs/common';
import { ClockService } from '@/clock/clock.service';
import { getPoints } from '@/common/utils/get-points.util';
import { isConstraintViolation } from '@/common/utils/is-constraint-violation.util';
import { FsObjectsService } from '@/prisma/fs-objects.service';
import { PrismaService } from '@/prisma/prisma.service';
import { S3Service } from '@/s3/s3.service';
import { JudgeService } from '@/judge/judge.service';
import type { SubmissionItemDto } from '@/submissions/dto';
import type {
  CreatedSubmissionDto,
  ProblemDto,
  ProblemItemDto,
  ProblemsDto,
  ProblemTestcaseDto,
} from './dto';
import type {
  LateRules,
  ScoredAssignment,
  StudentAssignment,
} from './interfaces';
import {
  IN_PROGRESS_STATUSES,
  IN_PROGRESS_UNIQUE_INDEX,
  STATEMENTS_FOLDER,
} from './problems.constants';
import {
  GRADE_STATUS,
  type GradeStatus,
} from '@repo/lib/classroom/grade-status';
import type { ProblemProgress } from '@repo/lib/classroom/problem-progress';
import {
  SUBMIT_STATUS,
  type SubmitStatus,
} from '@repo/lib/classroom/submit-status';

/**
 * Problems as the Students they are assigned to see them, with the caller's
 * scores. The one place Best score, late, Solved and Tried are worked out
 * (ADR 0008): from Submissions, under the Section's assignment as it is now.
 */
@Injectable()
export class ProblemsService {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly fsObjectsService: FsObjectsService,
    private readonly clockService: ClockService,
    private readonly s3Service: S3Service,
    private readonly judgeService: JudgeService,
  ) {}

  /** The Problem with its limits, late rules and test cases; only Sample ones carry their input and output. */
  async getProblem(
    userId: ModelRow<'User'>['id'],
    problemId: ModelRow<'Problem'>['id'],
  ): Promise<ProblemDto> {
    const assignment = await this.findAssignment(userId, problemId);
    const { section, problem, classroom, ...lateRules } = assignment;
    const { closedAt: _, ...classroomFields } = classroom;
    return {
      ...problem,
      ...lateRules,
      submitStatus: this.getSubmitStatus(assignment, this.clockService.now()),
      classroom: { ...classroomFields, sectionNumber: section.number },
      testcases: await this.findTestcases(problemId, problem.maxScore),
    };
  }

  /**
   * The Problem's statement PDF with this SHA-1, to show in the browser. One
   * the Problem does not have, even when it is stored for another, is the same
   * 404 as no Problem.
   */
  async getStatementPdf(
    userId: ModelRow<'User'>['id'],
    problemId: ModelRow<'Problem'>['id'],
    sha1: string,
  ): Promise<StreamableFile> {
    const { problem } = await this.findAssignment(userId, problemId);
    if (!problem.statementPdfSha1s.includes(sha1)) {
      throw new NotFoundException({
        code: API_ERROR_CODE.PROBLEM_NOT_FOUND,
        message: 'Problem not found',
      });
    }
    const { stream, length } = await this.s3Service.openFile(
      `${STATEMENTS_FOLDER}/${sha1}.pdf`,
    );
    return new StreamableFile(stream, {
      type: 'application/pdf',
      length,
      disposition: `inline; filename="${sha1}.pdf"`,
    });
  }

  /** A Submission's score under the assignment's late rules as they are now (null while it has no raw score), and whether it was late. */
  scoreSubmission(
    assignment: LateRules,
    sentAt: Date,
    rawScore: ModelRow<'Submission'>['rawScore'],
  ): Pick<SubmissionItemDto, 'score' | 'isLate'> {
    return {
      score:
        rawScore === null
          ? null
          : this.applyLateRules(assignment, sentAt, rawScore),
      isLate: this.isLate(assignment.lateAfter, sentAt),
    };
  }

  /**
   * The Problem's assignment to the Section `userId` is enrolled in, opened by
   * now. The one access rule for a single Problem and the Submissions to it:
   * 404 PROBLEM_NOT_FOUND, the same whether it does not exist, is not assigned
   * to that Section, has not opened, or the User has no Enrollment (a Teacher
   * never has one).
   */
  async findAssignment(
    userId: ModelRow<'User'>['id'],
    problemId: ModelRow<'Problem'>['id'],
  ): Promise<StudentAssignment> {
    const assignment = await this.prismaService.SectionProblem.select(
      'problemKind',
      'lateAfter',
      'allowLateSubmissions',
      'latePenaltyPct',
    )
      .where((sectionProblem, { fns }) =>
        fns.and(
          sectionProblem.problemId.eq(problemId),
          sectionProblem.opensAt.lte(this.clockService.now()),
          sectionProblem.section.some((section) =>
            section.enrollments.some((enrollment) =>
              enrollment.userId.eq(userId),
            ),
          ),
        ),
      )
      .include('section', (section) => section.select('number'))
      .include('problem', (problem) =>
        problem
          .select(
            'id',
            'title',
            'statement',
            'statementPdfSha1s',
            'timeLimitMs',
            'memoryLimitMb',
            'maxScore',
          )
          .include('classroom', (classroom) =>
            classroom.select('id', 'name', 'language', 'closedAt'),
          ),
      )
      .first();
    if (!assignment) {
      throw new NotFoundException({
        code: API_ERROR_CODE.PROBLEM_NOT_FOUND,
        message: 'Problem not found',
      });
    }
    // Required foreign keys; the ORM types every N:1 include as nullable.
    const { classroom, ...problem } = assignment.problem!;
    return {
      ...assignment,
      section: assignment.section!,
      problem,
      classroom: classroom!,
    };
  }

  /** Stores the uploaded source file as a QUEUED Submission, queues it for judging and returns its id. */
  async createSubmission(
    userId: ModelRow<'User'>['id'],
    problemId: ModelRow<'Problem'>['id'],
    file: Express.Multer.File,
  ): Promise<CreatedSubmissionDto> {
    const assignment = await this.findAssignment(userId, problemId);
    const now = this.clockService.now();
    const submitStatus = this.getSubmitStatus(assignment, now);
    if (submitStatus !== SUBMIT_STATUS.OPEN) {
      throw new ConflictException({
        code: submitStatus,
        message: 'Submissions to this Problem are closed',
      });
    }
    this.checkSourceFile(file, assignment.classroom.language);
    const inProgress = await this.prismaService.Submission.where((submission) =>
      submission.status.in(IN_PROGRESS_STATUSES),
    )
      .where({ userId })
      .select('id')
      .first();
    if (inProgress) {
      throw new ConflictException({
        code: API_ERROR_CODE.SUBMISSION_IN_PROGRESS,
        message: 'Another Submission is still being judged',
      });
    }
    // One transaction, so that a refused upload leaves no source file behind.
    const { id } = await db.transaction(async (tx) => {
      const sourceDigest = await this.fsObjectsService.store(
        file.buffer,
        `Source of User ${userId} for Problem ${problemId}`,
        tx,
      );
      return tx.orm.public.Submission.select('id')
        .create({ userId, problemId, sourceDigest, createdAt: now })
        .catch((err: unknown) => {
          // Another upload got in since the check above.
          if (isConstraintViolation(err, IN_PROGRESS_UNIQUE_INDEX)) {
            throw new ConflictException({
              code: API_ERROR_CODE.SUBMISSION_IN_PROGRESS,
              message: 'Another Submission is still being judged',
            });
          }
          throw err;
        });
    });
    try {
      await this.judgeService.enqueue(id);
    } catch (err) {
      // Left QUEUED with no job, it would refuse the Student's uploads forever.
      await this.prismaService.Submission.where({ id }).delete();
      throw err;
    }
    return { id };
  }

  /** The Section's opened assignments in the Teacher's order, with `userId`'s scores, and the Classroom's grading mode. */
  async listProblems(
    userId: ModelRow<'User'>['id'],
    classroomId: ModelRow<'Classroom'>['id'],
    sectionNumber: ModelRow<'Section'>['number'],
  ): Promise<ProblemsDto> {
    const [classroom, assignments] = await Promise.all([
      this.prismaService.Classroom.where({ id: classroomId })
        .select('gradingMode', 'optionalTarget')
        .first(),
      this.findScoredAssignments(userId, classroomId, sectionNumber),
    ]);
    const items = assignments
      .filter(({ status }) => status !== GRADE_STATUS.NOT_OPEN)
      .map(({ status: _status, ...item }) => item);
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
   * Every assignment of the Section, opened or not (a caller must not show a
   * Student the title or id of one that is not), Mandatory first, then
   * Optional, each in the Teacher's order, with `userId`'s Best score and
   * progress.
   */
  async findScoredAssignments(
    userId: ModelRow<'User'>['id'],
    classroomId: ModelRow<'Classroom'>['id'],
    sectionNumber: ModelRow<'Section'>['number'],
  ): Promise<ScoredAssignment[]> {
    const now = this.clockService.now();
    const assignments = await this.prismaService.SectionProblem.select(
      'problemId',
      'problemKind',
      'position',
      'opensAt',
      'lateAfter',
      'allowLateSubmissions',
      'latePenaltyPct',
    )
      .where((sectionProblem, { fns }) =>
        fns.and(
          sectionProblem.classroomId.eq(classroomId),
          sectionProblem.section.some(({ number }) => number.eq(sectionNumber)),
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
      .orderBy([
        // Stored as text: MANDATORY sorts before OPTIONAL.
        (sectionProblem) => sectionProblem.problemKind.asc(),
        (sectionProblem) => sectionProblem.position.asc(),
      ])
      .all();
    return assignments.map((assignment) => {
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
      const bestTries = tryOutcomes.filter(({ score }) => score === bestScore);
      const isSolvedLate =
        isSolved &&
        tryOutcomes.every(
          (tryOutcome) => !tryOutcome.isPassed || tryOutcome.isLateWhileClosed,
        );
      const progress = this.getProgress(isSolved, bestScore);
      return {
        problemId: assignment.problemId,
        problemKind: assignment.problemKind,
        position: assignment.position,
        title: problem.title,
        lateAfter: assignment.lateAfter,
        maxScore: problem.maxScore,
        bestScore,
        progress,
        isSolvedLate,
        status: this.getGradeStatus({
          isOpened: assignment.opensAt <= now,
          isSolvedLate,
          progress,
          bestTries,
        }),
      };
    });
  }

  /** Whether a Submission is taken at `now`, whatever the file; a closed Classroom comes before the late time. */
  private getSubmitStatus(
    assignment: StudentAssignment,
    now: Date,
  ): SubmitStatus {
    if (assignment.classroom.closedAt) return SUBMIT_STATUS.CLASSROOM_CLOSED;
    if (
      !assignment.allowLateSubmissions &&
      this.isLate(assignment.lateAfter, now)
    ) {
      return SUBMIT_STATUS.LATE_SUBMISSIONS_CLOSED;
    }
    return SUBMIT_STATUS.OPEN;
  }

  /** Refuses a source file the judge could not take, whatever the Student's code does. */
  private checkSourceFile(file: Express.Multer.File, language: Language): void {
    if (!isSourceFileName(file.originalname, language)) {
      throw new UnsupportedMediaTypeException({
        code: API_ERROR_CODE.FILE_TYPE_NOT_ALLOWED,
        message: "The file is not in the Classroom's language",
      });
    }
    if (file.size > MAX_SOURCE_FILE_BYTES) {
      throw new PayloadTooLargeException({
        code: API_ERROR_CODE.FILE_TOO_LARGE,
        message: 'The file is over 64 KB',
      });
    }
    if (
      language === Language.JAVA &&
      !hasPublicMainClass(new TextDecoder().decode(file.buffer))
    ) {
      throw new UnprocessableEntityException({
        code: API_ERROR_CODE.JAVA_MAIN_CLASS_MISSING,
        message: 'The file has no public class Main',
      });
    }
  }

  /** Whether `sentAt` is after the late time; without one, nothing is late. */
  private isLate(
    lateAfter: ModelRow<'SectionProblem'>['lateAfter'],
    sentAt: Date,
  ): boolean {
    return lateAfter !== null && sentAt > lateAfter;
  }

  /** Every test case in order, with its share of `maxScore` and, for a Sample one, its files as text. */
  private async findTestcases(
    problemId: ModelRow<'Problem'>['id'],
    maxScore: ModelRow<'Problem'>['maxScore'],
  ): Promise<ProblemTestcaseDto[]> {
    const testcases = await this.prismaService.Testcase.where({ problemId })
      .select(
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
    return Promise.all(
      testcases.map(
        async ({ weight, inputDigest, outputDigest, ...testcase }) => {
          const isSample = testcase.visibility === TestcaseVisibility.SAMPLE;
          return {
            ...testcase,
            points: getPoints(maxScore, weight, totalWeight),
            input: isSample ? await this.readText(inputDigest) : null,
            output: isSample ? await this.readText(outputDigest) : null,
          };
        },
      ),
    );
  }

  /** A stored file as UTF-8 text. */
  private async readText(
    digest: ModelRow<'FsObject'>['digest'],
  ): Promise<string> {
    const bytes = await this.fsObjectsService.read(digest);
    return new TextDecoder().decode(bytes);
  }

  /**
   * One Try under the assignment's late rules as they are now. Late: sent
   * after the late time (none = never late); a late Try takes the late penalty,
   * or scores 0 while late Submissions are closed. Passed: at least one Result,
   * all ACCEPTED.
   */
  private getTryOutcome(
    assignment: LateRules,
    submission: Pick<ModelRow<'Submission'>, 'createdAt' | 'rawScore'> & {
      results: { total: number; notAccepted: number };
    },
  ): {
    score: number;
    isLate: boolean;
    isLateWhileClosed: boolean;
    isPassed: boolean;
  } {
    const { createdAt, rawScore, results } = submission;
    const isLate = this.isLate(assignment.lateAfter, createdAt);
    return {
      // A DONE Submission always has its raw score.
      score: this.applyLateRules(assignment, createdAt, rawScore ?? 0),
      isLate,
      isLateWhileClosed: isLate && !assignment.allowLateSubmissions,
      isPassed: results.total > 0 && results.notAccepted === 0,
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

  /** The first `GRADE_STATUS` that applies; `bestTries` are the Tries that reach the Best score. */
  private getGradeStatus({
    isOpened,
    isSolvedLate,
    progress,
    bestTries,
  }: {
    readonly isOpened: boolean;
    readonly isSolvedLate: boolean;
    readonly progress: ProblemProgress;
    readonly bestTries: readonly {
      readonly isLate: boolean;
      readonly isLateWhileClosed: boolean;
    }[];
  }): GradeStatus {
    if (!isOpened) return GRADE_STATUS.NOT_OPEN;
    if (isSolvedLate) return GRADE_STATUS.SOLVED_LATE;
    // Such a Try scores 0, so the Best score is 0, even beside an on-time 0.
    if (bestTries.some((bestTry) => bestTry.isLateWhileClosed)) {
      return GRADE_STATUS.LATE_NOT_COUNTED;
    }
    const isBestScoreLate =
      bestTries.length > 0 && bestTries.every((bestTry) => bestTry.isLate);
    return isBestScoreLate ? GRADE_STATUS.LATE_COUNTED : progress;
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
