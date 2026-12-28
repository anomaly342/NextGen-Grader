import { API_ERROR_CODE } from '@repo/lib/api/error-codes';
import {
  SUBMIT_STATUS,
  type SubmitStatus,
} from '@repo/lib/classroom/submit-status';
import { TestcaseVisibility, type ModelRow } from '@repo/prisma';
import { Injectable, NotFoundException, StreamableFile } from '@nestjs/common';
import { ClockService } from '@/clock/clock.service';
import { getPoints } from '@/common/utils/get-points.util';
import { GradesService } from '@/grades/grades.service';
import { FsObjectsService } from '@/prisma/fs-objects.service';
import { PrismaService } from '@/prisma/prisma.service';
import { S3Service } from '@/s3/s3.service';
import type { ProblemDto, ProblemsDto, ProblemTestcaseDto } from './dto';
import type { StudentAssignment } from './interfaces';
import { STATEMENTS_FOLDER } from './problems.constants';

/**
 * Problems as the Students they are assigned to see them: which ones they may
 * open, and whether they may submit now. Scores come from `GradesService`.
 */
@Injectable()
export class ProblemsService {
  constructor(
    private readonly prismaService: PrismaService,
    private readonly fsObjectsService: FsObjectsService,
    private readonly clockService: ClockService,
    private readonly s3Service: S3Service,
    private readonly gradesService: GradesService,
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

  /** Whether a Submission is taken at `now`, whatever the file; a closed Classroom comes before the late time. */
  getSubmitStatus(assignment: StudentAssignment, now: Date): SubmitStatus {
    if (assignment.classroom.closedAt) return SUBMIT_STATUS.CLASSROOM_CLOSED;
    if (
      !assignment.allowLateSubmissions &&
      this.gradesService.isLate(assignment.lateAfter, now)
    ) {
      return SUBMIT_STATUS.LATE_SUBMISSIONS_CLOSED;
    }
    return SUBMIT_STATUS.OPEN;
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
      this.gradesService.findScoredAssignments(
        userId,
        classroomId,
        sectionNumber,
      ),
    ]);
    // The guard found the Classroom; a delete since then leaves an empty list.
    const { gradingMode, optionalTarget } = classroom!;
    return {
      gradingMode,
      optionalTarget,
      optionalScore:
        optionalTarget === null
          ? null
          : this.gradesService.sumScores(assignments).optionalScore,
      items: assignments,
    };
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
}
