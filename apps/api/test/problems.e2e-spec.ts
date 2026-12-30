import {
  ProblemKind,
  SubmissionStatus,
  TestcaseVisibility,
  Verdict,
} from '@repo/prisma';
import { getQueueToken } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import type { Test } from 'supertest';
import type TestAgent from 'supertest/lib/agent';
import type { ProblemDto } from '@/problems/dto';
import type { JudgeJobData } from '@/judge/interfaces';
import { JUDGE_QUEUE_NAME } from '@/judge/judge.constants';
import { FsObjectsService } from '@/prisma/fs-objects.service';
import { PrismaService } from '@/prisma/prisma.service';
import { assignProblem } from './support/assign-problem.util';
import { createClassroom } from './support/create-classroom.util';
import { createProblem } from './support/create-problem.util';
import { createSubmission } from './support/create-submission.util';
import { createSection } from './support/create-section.util';
import { createE2eApp } from './support/e2e-app.util';
import {
  AFTER_LATE,
  BEFORE_LATE,
  LATE_AFTER,
  MINIMAL_CLASSROOM,
} from './support/e2e-data.constants';
import { expectErrorCode } from './support/expect-error-code.util';
import { getUserId } from './support/get-user-id.util';
import type { E2eApp } from './support/interfaces';
import { listProblems } from './support/list-problems.util';
import { setUpClassroom } from './support/set-up-classroom.util';
import { signInStudent } from './support/sign-in-student.util';
import { storeStatementPdf } from './support/store-statement-pdf.util';
import { storeText } from './support/store-text.util';

describe('Problems (e2e)', () => {
  let e2e: E2eApp;
  let prismaService: PrismaService;
  let fsObjectsService: FsObjectsService;

  /** Uploads `source` to the Problem as `inputDevice`, as a file called `fileName`. */
  const upload = (
    inputDevice: TestAgent,
    problemId: number,
    source = 'int main() {}\n',
    fileName = 'main.cpp',
  ): Test =>
    inputDevice
      .post(`/api/problems/${problemId}/submissions`)
      .attach('file', Buffer.from(source), fileName);

  /** A refused upload leaves nothing behind. */
  const expectNoSubmissions = async (): Promise<void> => {
    expect(await prismaService.Submission.all()).toEqual([]);
  };

  beforeAll(async () => {
    // Uploads must stay QUEUED, even on a machine set up for judge.e2e-spec.ts.
    delete process.env['JUDGE_VMS'];
    e2e = await createE2eApp();
    prismaService = e2e.app.get(PrismaService);
    fsObjectsService = e2e.app.get(FsObjectsService);
  });

  beforeEach(async () => {
    await e2e.resetState();
  });

  afterAll(async () => {
    await e2e.close();
  });

  describe('GET /classrooms/:id/sections/:sectionNumber/problems', () => {
    it('lists an opened Problem the Student has not tried, with the grading mode', async () => {
      // Given an all-Mandatory Classroom with one opened Problem in the Student's Section
      const { classroomId, sections, student } = await setUpClassroom(e2e);
      const inputProblem = await createProblem(
        e2e,
        classroomId,
        'Lab 1: Hello',
      );
      await assignProblem(e2e, classroomId, sections[0], inputProblem.id, {
        lateAfter: new Date('2026-11-08T16:59:00.000Z'),
      });
      // When the Student lists their Section's Problems
      const actualBody = await listProblems(student, classroomId);
      // Then it is there, not tried, with no score yet
      expect(actualBody).toEqual({
        gradingMode: 'ALL_MANDATORY',
        optionalTarget: null,
        optionalScore: null,
        items: [
          {
            problemId: inputProblem.id,
            problemKind: 'MANDATORY',
            position: 1,
            title: 'Lab 1: Hello',
            lateAfter: '2026-11-08T16:59:00.000Z',
            maxScore: 100,
            bestScore: null,
            status: 'NOT_TRIED',
          },
        ],
      });
    });

    it('gives the highest score of several Tries, and Tried when none passed every test case', async () => {
      // Given three on-time Submissions, worth 20, 50 and 0
      const { classroomId, sections, student, studentId } =
        await setUpClassroom(e2e);
      const inputProblem = await createProblem(
        e2e,
        classroomId,
        'Lab 2',
        100,
        [2, 5, 3],
      );
      await assignProblem(e2e, classroomId, sections[0], inputProblem.id);
      for (const [i, verdicts] of [
        [Verdict.ACCEPTED, Verdict.WRONG_ANSWER, Verdict.WRONG_ANSWER],
        [Verdict.WRONG_ANSWER, Verdict.ACCEPTED, Verdict.WRONG_ANSWER],
        [Verdict.WRONG_ANSWER, Verdict.WRONG_ANSWER, Verdict.WRONG_ANSWER],
      ].entries()) {
        await createSubmission(e2e, studentId, inputProblem.id, {
          createdAt: new Date(`2026-10-10T0${i + 1}:00:00.000Z`),
          verdicts,
        });
      }
      // When the Student lists their Section's Problems
      const actualBody = await listProblems(student, classroomId);
      // Then the best of them counts, and the Problem is Tried
      expect(actualBody.items).toMatchObject([
        { bestScore: 50, status: 'TRIED' },
      ]);
    });

    it('is Solved once a Try passed every test case', async () => {
      // Given a failed Try, then one that passed both test cases
      const { classroomId, sections, student, studentId } =
        await setUpClassroom(e2e);
      const inputProblem = await createProblem(e2e, classroomId, 'Lab 3');
      await assignProblem(e2e, classroomId, sections[0], inputProblem.id);
      await createSubmission(e2e, studentId, inputProblem.id, {
        createdAt: new Date('2026-10-10T01:00:00.000Z'),
        verdicts: [Verdict.ACCEPTED, Verdict.TIME_LIMIT],
      });
      await createSubmission(e2e, studentId, inputProblem.id, {
        createdAt: new Date('2026-10-10T02:00:00.000Z'),
        verdicts: [Verdict.ACCEPTED, Verdict.ACCEPTED],
      });
      // When the Student lists their Section's Problems
      const actualBody = await listProblems(student, classroomId);
      // Then the Problem is Solved with full points
      expect(actualBody.items).toMatchObject([
        { bestScore: 100, status: 'SOLVED' },
      ]);
    });

    it('is Tried, not Solved, when a judged Try has no Results', async () => {
      // Given a judged Submission whose Results are all gone (its test cases were deleted)
      const { classroomId, sections, student, studentId } =
        await setUpClassroom(e2e);
      const inputProblem = await createProblem(e2e, classroomId, 'Lab 3b');
      await assignProblem(e2e, classroomId, sections[0], inputProblem.id);
      await createSubmission(e2e, studentId, inputProblem.id, {
        createdAt: new Date('2026-10-10T01:00:00.000Z'),
      });
      // When the Student lists their Section's Problems
      const actualBody = await listProblems(student, classroomId);
      // Then a Try with nothing passed does not make it Solved
      expect(actualBody.items).toMatchObject([
        { bestScore: 0, status: 'TRIED' },
      ]);
    });

    it('does not count a Compile error or a Judge error as a Try', async () => {
      // Given only a Compile error and a Judge error
      const { classroomId, sections, student, studentId } =
        await setUpClassroom(e2e);
      const inputProblem = await createProblem(e2e, classroomId, 'Lab 4');
      await assignProblem(e2e, classroomId, sections[0], inputProblem.id);
      await createSubmission(e2e, studentId, inputProblem.id, {
        createdAt: new Date('2026-10-10T01:00:00.000Z'),
        status: SubmissionStatus.COMPILE_ERROR,
      });
      await createSubmission(e2e, studentId, inputProblem.id, {
        createdAt: new Date('2026-10-10T02:00:00.000Z'),
        status: SubmissionStatus.JUDGE_ERROR,
        verdicts: [Verdict.ACCEPTED],
      });
      // When the Student lists their Section's Problems
      const actualBody = await listProblems(student, classroomId);
      // Then the Problem is still Not tried
      expect(actualBody.items).toMatchObject([
        { bestScore: null, status: 'NOT_TRIED' },
      ]);
    });

    it('takes the late penalty off a late Try while late Submissions are allowed', async () => {
      // Given a 20% late penalty, and a full-score Try after the late time
      const { classroomId, sections, student, studentId } =
        await setUpClassroom(e2e);
      const inputProblem = await createProblem(e2e, classroomId, 'Lab 5');
      await assignProblem(e2e, classroomId, sections[0], inputProblem.id, {
        lateAfter: LATE_AFTER,
        allowLateSubmissions: true,
        latePenaltyPct: 20,
      });
      await createSubmission(e2e, studentId, inputProblem.id, {
        createdAt: AFTER_LATE,
        verdicts: [Verdict.ACCEPTED, Verdict.ACCEPTED],
      });
      // When the Student lists their Section's Problems
      const actualBody = await listProblems(student, classroomId);
      // Then it is Solved, worth 100 × 0.8
      expect(actualBody.items).toMatchObject([
        {
          bestScore: 80,
          status: 'SOLVED_LATE_COUNTED',
        },
      ]);
    });

    it('scores a late Try 0 while late Submissions are not allowed', async () => {
      // Given late Submissions not allowed, and a partly passing Try after the late time
      const { classroomId, sections, student, studentId } =
        await setUpClassroom(e2e);
      const inputProblem = await createProblem(e2e, classroomId, 'Lab 6');
      await assignProblem(e2e, classroomId, sections[0], inputProblem.id, {
        lateAfter: LATE_AFTER,
        allowLateSubmissions: false,
        latePenaltyPct: 20,
      });
      await createSubmission(e2e, studentId, inputProblem.id, {
        createdAt: AFTER_LATE,
        verdicts: [Verdict.ACCEPTED, Verdict.WRONG_ANSWER],
      });
      // When the Student lists their Section's Problems
      const actualBody = await listProblems(student, classroomId);
      // Then the Try counts as Tried but scores 0
      expect(actualBody.items).toMatchObject([
        { bestScore: 0, status: 'LATE_NOT_COUNTED' },
      ]);
    });

    it('flags a Problem Solved only by late work that scores 0, with the on-time Best score', async () => {
      // Given late Submissions not allowed, a partial Try on time and a full Try after the late time
      const { classroomId, sections, student, studentId } =
        await setUpClassroom(e2e);
      const inputProblem = await createProblem(e2e, classroomId, 'Lab 7');
      await assignProblem(e2e, classroomId, sections[0], inputProblem.id, {
        lateAfter: LATE_AFTER,
        allowLateSubmissions: false,
      });
      await createSubmission(e2e, studentId, inputProblem.id, {
        createdAt: BEFORE_LATE,
        verdicts: [Verdict.ACCEPTED, Verdict.RUNTIME_ERROR],
      });
      await createSubmission(e2e, studentId, inputProblem.id, {
        createdAt: AFTER_LATE,
        verdicts: [Verdict.ACCEPTED, Verdict.ACCEPTED],
      });
      // When the Student lists their Section's Problems
      const actualBody = await listProblems(student, classroomId);
      // Then it is Solved, flagged, and worth what the on-time Try earned
      expect(actualBody.items).toMatchObject([
        { bestScore: 50, status: 'SOLVED_LATE' },
      ]);
    });

    it("lists only the Section's assignments, Mandatory then Optional, each in the Teacher's order", async () => {
      // Given a Mandatory and Optional Classroom whose Problems were assigned out of order
      const { classroomId, sections, student } = await setUpClassroom(
        e2e,
        {
          ...MINIMAL_CLASSROOM,
          gradingMode: 'MANDATORY_AND_OPTIONAL',
          optionalPoints: 5,
          optionalTarget: 300,
        },
        2,
      );
      for (const [title, problemKind, position] of [
        ['Optional B', ProblemKind.OPTIONAL, 2],
        ['Mandatory B', ProblemKind.MANDATORY, 2],
        ['Optional A', ProblemKind.OPTIONAL, 1],
        ['Mandatory A', ProblemKind.MANDATORY, 1],
      ] as const) {
        const inputProblem = await createProblem(e2e, classroomId, title);
        await assignProblem(e2e, classroomId, sections[0], inputProblem.id, {
          problemKind,
          position,
        });
      }
      const inputOtherProblem = await createProblem(
        e2e,
        classroomId,
        'Section 2 only',
      );
      await assignProblem(e2e, classroomId, sections[1], inputOtherProblem.id);
      // When the Student lists their Section's Problems
      const actualBody = await listProblems(student, classroomId);
      // Then they come in groups and in order, with the Optional target
      expect(actualBody).toMatchObject({
        gradingMode: 'MANDATORY_AND_OPTIONAL',
        optionalTarget: 300,
        items: [
          { title: 'Mandatory A', problemKind: 'MANDATORY', position: 1 },
          { title: 'Mandatory B', problemKind: 'MANDATORY', position: 2 },
          { title: 'Optional A', problemKind: 'OPTIONAL', position: 1 },
          { title: 'Optional B', problemKind: 'OPTIONAL', position: 2 },
        ],
      });
    });

    it('adds up only the Optional Best scores toward the Optional target', async () => {
      // Given Optional Best scores of 120 and 150 against a target of 300, and a Mandatory Best score of 100
      const { classroomId, sections, studentId, student } =
        await setUpClassroom(e2e, {
          ...MINIMAL_CLASSROOM,
          gradingMode: 'MANDATORY_AND_OPTIONAL',
          optionalPoints: 5,
          optionalTarget: 300,
        });
      for (const [title, problemKind, weights] of [
        ['Optional A', ProblemKind.OPTIONAL, [3, 2]],
        ['Optional B', ProblemKind.OPTIONAL, [3, 1]],
        ['Mandatory A', ProblemKind.MANDATORY, [1, 1]],
      ] as const) {
        const inputProblem = await createProblem(
          e2e,
          classroomId,
          title,
          200,
          weights,
        );
        await assignProblem(e2e, classroomId, sections[0], inputProblem.id, {
          problemKind,
        });
        await createSubmission(e2e, studentId, inputProblem.id, {
          createdAt: BEFORE_LATE,
          verdicts: [Verdict.ACCEPTED, Verdict.WRONG_ANSWER],
        });
      }
      // When the Student lists their Section's Problems
      const actualBody = await listProblems(student, classroomId);
      // Then only the Optional Best scores count
      expect(actualBody.optionalScore).toBe(270);
    });

    it('gives an Optional score above the Optional target in full', async () => {
      // Given Optional Best scores of 200 and 150 against a target of 300
      const { classroomId, sections, studentId, student } =
        await setUpClassroom(e2e, {
          ...MINIMAL_CLASSROOM,
          gradingMode: 'MANDATORY_AND_BONUS',
          optionalPoints: 5,
          optionalTarget: 300,
        });
      for (const [title, weights] of [
        ['Optional A', [1, 0]],
        ['Optional B', [3, 1]],
      ] as const) {
        const inputProblem = await createProblem(
          e2e,
          classroomId,
          title,
          200,
          weights,
        );
        await assignProblem(e2e, classroomId, sections[0], inputProblem.id, {
          problemKind: ProblemKind.OPTIONAL,
        });
        await createSubmission(e2e, studentId, inputProblem.id, {
          createdAt: BEFORE_LATE,
          verdicts: [Verdict.ACCEPTED, Verdict.WRONG_ANSWER],
        });
      }
      // When the Student lists their Section's Problems
      const actualBody = await listProblems(student, classroomId);
      // Then the Optional score does not stop at the target
      expect(actualBody.optionalScore).toBe(350);
    });

    it('gives an Optional score of 0 with an Optional target but no opened assignment', async () => {
      // Given a Classroom with an Optional target whose only Problem opens later
      const { classroomId, sections, student } = await setUpClassroom(e2e, {
        ...MINIMAL_CLASSROOM,
        gradingMode: 'MANDATORY_AND_OPTIONAL',
        optionalPoints: 5,
        optionalTarget: 300,
      });
      const inputProblem = await createProblem(e2e, classroomId, 'Later');
      await assignProblem(e2e, classroomId, sections[0], inputProblem.id, {
        problemKind: ProblemKind.OPTIONAL,
        opensAt: new Date('2026-11-01T10:00:00.000Z'),
      });
      // When the Student lists their Section's Problems
      const actualBody = await listProblems(student, classroomId);
      // Then there are no items and the Optional score is 0
      expect(actualBody).toMatchObject({
        optionalTarget: 300,
        optionalScore: 0,
        items: [],
      });
    });

    it('gives a null Optional score in an all-Mandatory Classroom with no opened assignment', async () => {
      // Given an all-Mandatory Classroom with nothing assigned
      const { classroomId, student } = await setUpClassroom(e2e);
      // When the Student lists their Section's Problems
      const actualBody = await listProblems(student, classroomId);
      // Then the Optional score is null, like the target
      expect(actualBody).toMatchObject({
        optionalTarget: null,
        optionalScore: null,
        items: [],
      });
    });

    it('leaves out a Problem that opens later, and shows it once it opens', async () => {
      // Given a Problem that opens an hour after now
      const { classroomId, sections, student } = await setUpClassroom(e2e);
      const inputProblem = await createProblem(e2e, classroomId, 'Lab 9');
      await assignProblem(e2e, classroomId, sections[0], inputProblem.id, {
        opensAt: new Date('2026-11-01T10:00:00.000Z'),
      });
      // When the Student lists their Section's Problems now, and again after it opens
      const actualBefore = await listProblems(student, classroomId);
      e2e.clock.advance(60 * 60 * 1000);
      const actualAfter = await listProblems(student, classroomId);
      // Then it is absent before and listed from its opening time on
      expect(actualBefore.items).toEqual([]);
      expect(actualAfter.items).toMatchObject([{ title: 'Lab 9' }]);
    });

    it("refuses another Section's number with FORBIDDEN", async () => {
      // Given a Student in Section 1 of a Classroom with two Sections
      const { classroomId, sections, student } = await setUpClassroom(
        e2e,
        MINIMAL_CLASSROOM,
        2,
      );
      const inputProblem = await createProblem(
        e2e,
        classroomId,
        'Section 2 only',
      );
      await assignProblem(e2e, classroomId, sections[1], inputProblem.id);
      // When they ask for Section 2's Problems
      // Then they are refused
      await expectErrorCode(
        student.get(`/api/classrooms/${classroomId}/sections/2/problems`),
        403,
        'FORBIDDEN',
      );
    });

    it('answers CLASSROOM_NOT_FOUND for a Classroom the Student is not in', async () => {
      // Given a second Classroom the Student never joined, with an opened Problem
      const { teacher, student } = await setUpClassroom(e2e);
      const inputId = await createClassroom(teacher);
      const inputSection = await createSection(teacher, inputId);
      const inputProblem = await createProblem(e2e, inputId, 'Not yours');
      await assignProblem(e2e, inputId, inputSection, inputProblem.id);
      // When the Student asks for its Section 1's Problems
      // Then the Classroom does not exist for them
      await expectErrorCode(
        student.get(`/api/classrooms/${inputId}/sections/1/problems`),
        404,
        'CLASSROOM_NOT_FOUND',
      );
    });

    it('scores a moved Student by their new Section, even for earlier Submissions', async () => {
      // Given a Try late for Section 1 (late off) but on time for Section 2
      const { classroomId, sections, student, studentId } =
        await setUpClassroom(e2e, MINIMAL_CLASSROOM, 2);
      const inputProblem = await createProblem(e2e, classroomId, 'Lab 8');
      await assignProblem(e2e, classroomId, sections[0], inputProblem.id, {
        lateAfter: LATE_AFTER,
        allowLateSubmissions: false,
      });
      await assignProblem(e2e, classroomId, sections[1], inputProblem.id, {
        lateAfter: new Date('2026-10-23T16:59:00.000Z'),
        allowLateSubmissions: false,
      });
      await createSubmission(e2e, studentId, inputProblem.id, {
        createdAt: AFTER_LATE,
        verdicts: [Verdict.ACCEPTED, Verdict.ACCEPTED],
      });
      // When the Student is moved to Section 2 and lists its Problems
      await prismaService.Enrollment.where({
        classroomId,
        userId: studentId,
      }).update({ sectionId: sections[1].id });
      const actualBody = await listProblems(student, classroomId, 2);
      // Then the Try is on time and counts in full
      expect(actualBody.items).toMatchObject([
        {
          lateAfter: '2026-10-23T16:59:00.000Z',
          bestScore: 100,
          status: 'SOLVED',
        },
      ]);
    });
  });

  describe('GET /problems/:id', () => {
    it('shows the Problem, with input and output on Sample test cases only', async () => {
      // Given an opened Problem worth 80 with a Sample of weight 1 and a Hidden of weight 3 that has its own limits
      const { classroomId, sections, student } = await setUpClassroom(e2e);
      const inputProblem = await prismaService.Problem.create({
        classroomId,
        title: 'A + B',
        statement: 'Print $a + b$.',
        maxScore: 80,
      });
      const inputHiddenInputDigest = await storeText(e2e, '10 20\n');
      const inputHiddenOutputDigest = await storeText(e2e, '30\n');
      const inputSampleInputDigest = await storeText(e2e, '1 2\n');
      const inputSampleOutputDigest = await storeText(e2e, '3\n');
      await prismaService.Testcase.create({
        problemId: inputProblem.id,
        position: 2,
        weight: 3,
        inputDigest: inputHiddenInputDigest,
        outputDigest: inputHiddenOutputDigest,
        timeLimitMs: 2000,
        memoryLimitMb: 512,
      });
      await prismaService.Testcase.create({
        problemId: inputProblem.id,
        position: 1,
        visibility: TestcaseVisibility.SAMPLE,
        inputDigest: inputSampleInputDigest,
        outputDigest: inputSampleOutputDigest,
      });
      await assignProblem(e2e, classroomId, sections[0], inputProblem.id, {
        problemKind: ProblemKind.OPTIONAL,
        lateAfter: new Date('2026-11-08T16:59:00.000Z'),
        allowLateSubmissions: true,
        latePenaltyPct: 20,
      });
      // When the Student opens it
      const { body: actualBody } = (await student
        .get(`/api/problems/${inputProblem.id}`)
        .expect(200)) as { body: ProblemDto };
      // Then everything is there, test cases in order, and the Hidden one without data
      expect(actualBody).toEqual({
        id: inputProblem.id,
        title: 'A + B',
        statement: 'Print $a + b$.',
        statementPdfSha1s: [],
        timeLimitMs: 1000,
        memoryLimitMb: 256,
        maxScore: 80,
        problemKind: 'OPTIONAL',
        lateAfter: '2026-11-08T16:59:00.000Z',
        allowLateSubmissions: true,
        latePenaltyPct: 20,
        submitStatus: 'OPEN',
        classroom: {
          id: classroomId,
          name: 'Programming Fundamentals',
          language: 'CPP17',
          sectionNumber: 1,
        },
        testcases: [
          {
            position: 1,
            visibility: 'SAMPLE',
            points: 20,
            timeLimitMs: null,
            memoryLimitMb: null,
            input: '1 2\n',
            output: '3\n',
          },
          {
            position: 2,
            visibility: 'HIDDEN',
            points: 60,
            timeLimitMs: 2000,
            memoryLimitMb: 512,
            input: null,
            output: null,
          },
        ],
      });
    });
  });

  describe('GET /problems/:id submitStatus', () => {
    it('turns from open to late Submissions closed, then to Classroom closed, which comes first', async () => {
      // Given a Problem due in an hour that allows no late Submissions
      const { classroomId, sections, student } = await setUpClassroom(e2e);
      const inputProblem = await createProblem(e2e, classroomId, 'Due soon');
      await assignProblem(e2e, classroomId, sections[0], inputProblem.id, {
        lateAfter: new Date('2026-11-01T10:00:00.000Z'),
      });
      const getStatus = async (): Promise<ProblemDto['submitStatus']> => {
        const { body } = (await student
          .get(`/api/problems/${inputProblem.id}`)
          .expect(200)) as { body: ProblemDto };
        return body.submitStatus;
      };
      // When the Student opens it at the late time, just after it, and once the Classroom is closed too
      e2e.clock.advance(60 * 60 * 1000);
      const actualAtLateTime = await getStatus();
      e2e.clock.advance(1);
      const actualAfterLateTime = await getStatus();
      await prismaService.Classroom.where({ id: classroomId }).update({
        closedAt: new Date('2026-11-01T10:00:00.000Z'),
      });
      const actualWhenClosed = await getStatus();
      // Then each time the page learns why it cannot submit
      expect([actualAtLateTime, actualAfterLateTime, actualWhenClosed]).toEqual(
        ['OPEN', 'LATE_SUBMISSIONS_CLOSED', 'CLASSROOM_CLOSED'],
      );
    });
  });

  describe('GET /problems/:id/submissions', () => {
    it("lists the caller's Submissions newest first, scored under the late rules", async () => {
      // Given a 20% late penalty, a Student with an on-time Try, a late Try and a Compile error, and a classmate's Try
      const { classroomId, sections, student, studentId } =
        await setUpClassroom(e2e);
      const inputProblem = await createProblem(e2e, classroomId, 'Lab 10');
      await assignProblem(e2e, classroomId, sections[0], inputProblem.id, {
        lateAfter: LATE_AFTER,
        allowLateSubmissions: true,
        latePenaltyPct: 20,
      });
      await createSubmission(e2e, studentId, inputProblem.id, {
        createdAt: AFTER_LATE,
        verdicts: [Verdict.ACCEPTED, Verdict.ACCEPTED],
      });
      await createSubmission(e2e, studentId, inputProblem.id, {
        createdAt: BEFORE_LATE,
        verdicts: [Verdict.ACCEPTED, Verdict.WRONG_ANSWER],
      });
      await createSubmission(e2e, studentId, inputProblem.id, {
        createdAt: new Date('2026-10-22T03:00:00.000Z'),
        status: SubmissionStatus.COMPILE_ERROR,
      });
      const inputClassmate = await signInStudent(
        e2e,
        's6601012345679@email.kmutnb.ac.th',
      );
      const inputClassmateId = await getUserId(inputClassmate);
      await createSubmission(e2e, inputClassmateId, inputProblem.id, {
        createdAt: BEFORE_LATE,
      });
      // When the Student lists them
      const { body: actualBody } = (await student
        .get(`/api/problems/${inputProblem.id}/submissions`)
        .expect(200)) as { body: unknown };
      // Then only their own are there, the late one 20% lower, and a Compile error has no score
      expect(actualBody).toEqual([
        {
          id: 3,
          status: 'COMPILE_ERROR',
          createdAt: '2026-10-22T03:00:00.000Z',
          score: null,
          isLate: true,
        },
        {
          id: 1,
          status: 'DONE',
          createdAt: '2026-10-21T03:00:00.000Z',
          score: 80,
          isLate: true,
        },
        {
          id: 2,
          status: 'DONE',
          createdAt: '2026-10-20T16:00:00.000Z',
          score: 50,
          isLate: false,
        },
      ]);
    });

    it('gives only the newest ones with a limit, which must be 1 or more', async () => {
      // Given three Submissions, the second one the oldest
      const { classroomId, sections, student, studentId } =
        await setUpClassroom(e2e);
      const inputProblem = await createProblem(e2e, classroomId, 'Lab 21');
      await assignProblem(e2e, classroomId, sections[0], inputProblem.id);
      for (const inputDay of ['21', '20', '22']) {
        await createSubmission(e2e, studentId, inputProblem.id, {
          createdAt: new Date(`2026-10-${inputDay}T03:00:00.000Z`),
        });
      }
      const inputPath = `/api/problems/${inputProblem.id}/submissions`;
      // When the Student asks for the newest two
      const { body: actualBody } = (await student
        .get(`${inputPath}?limit=2`)
        .expect(200)) as { body: { id: number }[] };
      // Then the oldest is left out, and a limit of 0 is refused
      expect(actualBody.map(({ id }) => id)).toEqual([3, 1]);
      await student.get(`${inputPath}?limit=0`).expect(400);
    });
  });

  describe('GET /problems/:id/statement-pdfs/:sha1', () => {
    it("gives the Problem's PDF inline and 404 for a PDF it does not have", async () => {
      // Given a Problem whose statement is two PDFs, and a stored PDF that is not one of them
      const { classroomId, sections, student } = await setUpClassroom(e2e);
      const inputSecondPdf = Buffer.from('%PDF-1.4 hints');
      const inputFirstSha1 = await storeStatementPdf(
        Buffer.from('%PDF-1.4 statement'),
      );
      const inputSecondSha1 = await storeStatementPdf(inputSecondPdf);
      const inputOtherSha1 = await storeStatementPdf(
        Buffer.from('%PDF-1.4 other'),
      );
      const inputProblem = await prismaService.Problem.create({
        classroomId,
        title: 'Dijkstra',
        statementPdfSha1s: [inputFirstSha1, inputSecondSha1],
      });
      await assignProblem(e2e, classroomId, sections[0], inputProblem.id);
      const inputPath = `/api/problems/${inputProblem.id}/statement-pdfs`;
      // When the Student opens the second one
      const actualResponse = await student
        .get(`${inputPath}/${inputSecondSha1}`)
        .buffer(true)
        .expect(200);
      // Then its bytes come back to show in the browser, named by its SHA-1
      expect(actualResponse.body).toEqual(inputSecondPdf);
      expect(actualResponse.headers).toMatchObject({
        'content-type': 'application/pdf',
        'content-length': '14',
        'content-disposition':
          'inline; filename="a53cc09564b09826e04bd29d84add8db1fc50dcf.pdf"',
      });
      await expectErrorCode(
        student.get(`${inputPath}/${inputOtherSha1}`),
        404,
        'PROBLEM_NOT_FOUND',
      );
    });
  });

  describe('POST /problems/:id/submissions', () => {
    it('stores the file as a QUEUED Submission and queues it for judging', async () => {
      // Given an opened Problem
      const { classroomId, sections, student } = await setUpClassroom(e2e);
      const inputProblem = await createProblem(e2e, classroomId, 'Lab 11');
      await assignProblem(e2e, classroomId, sections[0], inputProblem.id);
      const inputSource = 'int main() { return 0; } // สวัสดี\n';
      // When the Student uploads a C++ file, whatever its name
      const { body: actualBody } = (await student
        .post(`/api/problems/${inputProblem.id}/submissions`)
        .attach('file', Buffer.from(inputSource), 'My lab (final).CPP')
        .expect(201)) as { body: { id: number } };
      // Then the answer is only the new id, of a Submission sent now, waiting with the exact bytes
      expect(actualBody).toEqual({ id: expect.any(Number) as number });
      const { body: actualSubmissions } = (await student
        .get(`/api/problems/${inputProblem.id}/submissions`)
        .expect(200)) as { body: unknown };
      expect(actualSubmissions).toEqual([
        {
          id: actualBody.id,
          status: 'QUEUED',
          createdAt: e2e.clock.now().toISOString(),
          score: null,
          isLate: false,
        },
      ]);
      const actualSubmission = await prismaService.Submission.where({
        id: actualBody.id,
      }).first();
      const actualBytes = await fsObjectsService.read(
        actualSubmission!.sourceDigest,
      );
      expect(new TextDecoder().decode(actualBytes)).toBe(inputSource);
      const actualJobs = await e2e.app
        .get<Queue<JudgeJobData>>(getQueueToken(JUDGE_QUEUE_NAME))
        .getPrioritized();
      expect(actualJobs.map(({ data }) => data)).toEqual([
        { submissionId: actualBody.id },
      ]);
    });

    it('refuses any file once late Submissions, then the Classroom, are closed', async () => {
      // Given late Submissions not allowed and a late time just passed, and a file wrong in its own ways too
      const { classroomId, sections, student } = await setUpClassroom(e2e);
      const inputProblem = await createProblem(e2e, classroomId, 'Lab 12');
      await assignProblem(e2e, classroomId, sections[0], inputProblem.id, {
        lateAfter: LATE_AFTER,
        allowLateSubmissions: false,
      });
      const uploadWrongFile = (): Test =>
        upload(student, inputProblem.id, 'x'.repeat(100_000), 'notes.txt');
      // When the Student uploads it, then again once the Classroom is closed as well
      // Then the late rule answers first, and the closed Classroom before it
      await expectErrorCode(uploadWrongFile(), 409, 'LATE_SUBMISSIONS_CLOSED');
      await prismaService.Classroom.where({ id: classroomId }).update({
        closedAt: new Date('2026-11-01T08:00:00.000Z'),
      });
      await expectErrorCode(uploadWrongFile(), 409, 'CLASSROOM_CLOSED');
      await expectNoSubmissions();
    });

    it.each([
      ['C11', '.c', '.cpp'],
      ['CPP17', '.cpp', '.c'],
      ['JAVA', '.java', '.class'],
      ['PYTHON3', '.py', ''],
    ])(
      'takes only a %s Classroom’s own file extension, before its size counts',
      async (inputLanguage, inputExtension, inputWrongExtension) => {
        // Given a Classroom in that language with an opened Problem
        const { classroomId, sections, student } = await setUpClassroom(e2e, {
          ...MINIMAL_CLASSROOM,
          language: inputLanguage,
        });
        const inputProblem = await createProblem(e2e, classroomId, 'Lab 13');
        await assignProblem(e2e, classroomId, sections[0], inputProblem.id);
        // When the Student uploads a too large file with another extension, then one with its own
        // Then only the second is taken
        await expectErrorCode(
          upload(
            student,
            inputProblem.id,
            'x'.repeat(100_000),
            `main${inputWrongExtension}`,
          ),
          415,
          'FILE_TYPE_NOT_ALLOWED',
        );
        await expectNoSubmissions();
        await upload(
          student,
          inputProblem.id,
          'public class Main {}',
          `main${inputExtension}`,
        ).expect(201);
      },
    );

    it('takes a file of 64 KB and refuses one byte more', async () => {
      // Given an opened Problem in a Java Classroom
      const { classroomId, sections, student } = await setUpClassroom(e2e, {
        ...MINIMAL_CLASSROOM,
        language: 'JAVA',
      });
      const inputProblem = await createProblem(e2e, classroomId, 'Lab 14');
      await assignProblem(e2e, classroomId, sections[0], inputProblem.id);
      // When the Student uploads one byte too many, with no class Main either, then exactly 64 KB
      // Then the size answers first, and the second file is taken whole
      await expectErrorCode(
        upload(student, inputProblem.id, 'x'.repeat(65_537), 'Main.java'),
        413,
        'FILE_TOO_LARGE',
      );
      await expectNoSubmissions();
      const inputLargest = 'public class Main {}'.padEnd(65_536);
      await upload(student, inputProblem.id, inputLargest, 'Main.java').expect(
        201,
      );
      const actualSubmission = await prismaService.Submission.first();
      const actualBytes = await fsObjectsService.read(
        actualSubmission!.sourceDigest,
      );
      expect(actualBytes).toHaveLength(65_536);
    });

    it('refuses a Java file without a public class Main, even while another Submission waits', async () => {
      // Given a Java Classroom and a Submission of the Student's still waiting
      const { classroomId, sections, student, studentId } =
        await setUpClassroom(e2e, { ...MINIMAL_CLASSROOM, language: 'JAVA' });
      const inputProblem = await createProblem(e2e, classroomId, 'Lab 15');
      await assignProblem(e2e, classroomId, sections[0], inputProblem.id);
      await createSubmission(e2e, studentId, inputProblem.id, {
        createdAt: BEFORE_LATE,
        status: SubmissionStatus.QUEUED,
      });
      // When the Student uploads a class of another name
      // Then the missing class answers first
      await expectErrorCode(
        upload(
          student,
          inputProblem.id,
          '// public class Main\npublic class Solution {}',
          'Main.java',
        ),
        422,
        'JAVA_MAIN_CLASS_MISSING',
      );
    });

    it('refuses a second upload, to any Problem, until the first is judged', async () => {
      // Given two opened Problems and a Submission to the first
      const { classroomId, sections, student } = await setUpClassroom(e2e);
      const inputFirst = await createProblem(e2e, classroomId, 'Lab 16');
      await assignProblem(e2e, classroomId, sections[0], inputFirst.id);
      const inputSecond = await createProblem(e2e, classroomId, 'Lab 17');
      await assignProblem(e2e, classroomId, sections[0], inputSecond.id, {
        position: 2,
      });
      const { body: inputWaiting } = (await upload(
        student,
        inputFirst.id,
      ).expect(201)) as { body: { id: number } };
      const setStatus = async (status: SubmissionStatus): Promise<void> => {
        await prismaService.Submission.where({ id: inputWaiting.id }).update({
          status,
        });
      };
      // When the Student uploads to the second while the first waits, compiles and is judged
      // Then each upload is refused, until the first is done
      for (const inputStatus of [
        SubmissionStatus.QUEUED,
        SubmissionStatus.COMPILING,
        SubmissionStatus.JUDGING,
      ]) {
        await setStatus(inputStatus);
        await expectErrorCode(
          upload(student, inputSecond.id),
          409,
          'SUBMISSION_IN_PROGRESS',
        );
      }
      expect(await prismaService.Submission.all()).toHaveLength(1);
      await setStatus(SubmissionStatus.COMPILE_ERROR);
      await upload(student, inputSecond.id).expect(201);
    });

    it('answers 400 to a request without a file', async () => {
      // Given an opened Problem
      const { classroomId, sections, student } = await setUpClassroom(e2e);
      const inputProblem = await createProblem(e2e, classroomId, 'Lab 20');
      await assignProblem(e2e, classroomId, sections[0], inputProblem.id);
      // When the Student sends a form with no file in it
      // Then it is refused as a bad request
      await student
        .post(`/api/problems/${inputProblem.id}/submissions`)
        .field('note', 'no file')
        .expect(400);
      await expectNoSubmissions();
    });

    it('leaves no Submission waiting when it cannot be queued', async () => {
      // Given an opened Problem, and a queue that fails once
      const { classroomId, sections, student } = await setUpClassroom(e2e);
      const inputProblem = await createProblem(e2e, classroomId, 'Lab 19');
      await assignProblem(e2e, classroomId, sections[0], inputProblem.id);
      const mockAdd = jest
        .spyOn(e2e.app.get<Queue>(getQueueToken(JUDGE_QUEUE_NAME)), 'add')
        .mockRejectedValueOnce(new Error('Redis is down'));
      // When the Student uploads, then uploads again
      // Then the first fails, and does not block the second as in progress
      await upload(student, inputProblem.id).expect(500);
      await expectNoSubmissions();
      await upload(student, inputProblem.id).expect(201);
      mockAdd.mockRestore();
    });

    it('takes exactly one of two uploads sent at once', async () => {
      // Given an opened Problem
      const { classroomId, sections, student } = await setUpClassroom(e2e);
      const inputProblem = await createProblem(e2e, classroomId, 'Lab 18');
      await assignProblem(e2e, classroomId, sections[0], inputProblem.id);
      // When the Student uploads two files at the same moment: neither is stored until both got that far
      let mockRelease!: () => void;
      const mockBothArrived = new Promise<void>((resolve) => {
        mockRelease = resolve;
      });
      const inputRealStore = fsObjectsService.store.bind(
        fsObjectsService,
      ) as FsObjectsService['store'];
      const mockStore = jest.spyOn(fsObjectsService, 'store');
      mockStore.mockImplementation(async (...storeArguments) => {
        if (mockStore.mock.calls.length === 2) mockRelease();
        await mockBothArrived;
        return inputRealStore(...storeArguments);
      });
      const actualResponses = await Promise.all([
        upload(student, inputProblem.id, 'int main() { return 1; }'),
        upload(student, inputProblem.id, 'int main() { return 2; }'),
      ]);
      mockStore.mockRestore();
      // Then one becomes a Submission and the other is told to wait
      const [actualTaken, actualRefused] = actualResponses.toSorted(
        (a, b) => a.status - b.status,
      );
      expect(actualTaken.status).toBe(201);
      expect(actualRefused.status).toBe(409);
      expect(actualRefused.body).toMatchObject({
        code: 'SUBMISSION_IN_PROGRESS',
      });
      const actualSubmissions = await prismaService.Submission.all();
      expect(actualSubmissions).toHaveLength(1);
      // and only the taken one's source file is stored
      const actualSources = await prismaService.FsObject.where((fsObject) =>
        fsObject.description.ilike('Source of User %'),
      )
        .select('digest')
        .all();
      expect(actualSources).toEqual([
        { digest: actualSubmissions[0].sourceDigest },
      ]);
    });

    it('answers PROBLEM_NOT_FOUND when the Classroom is deleted before the Submission is saved', async () => {
      // Given an opened Problem
      const { teacher, classroomId, sections, student } =
        await setUpClassroom(e2e);
      const inputProblem = await createProblem(e2e, classroomId, 'Lab 20');
      await assignProblem(e2e, classroomId, sections[0], inputProblem.id);
      // When the owner deletes the Classroom once the Student's upload has passed every check
      const inputRealStore = fsObjectsService.store.bind(
        fsObjectsService,
      ) as FsObjectsService['store'];
      const mockStore = jest
        .spyOn(fsObjectsService, 'store')
        .mockImplementationOnce(async (...storeArguments) => {
          await teacher.delete(`/api/classrooms/${classroomId}`).expect(204);
          return inputRealStore(...storeArguments);
        });
      const actualResponse = await upload(student, inputProblem.id);
      mockStore.mockRestore();
      // Then the upload is refused, and leaves nothing behind
      expect(actualResponse.status).toBe(404);
      expect(actualResponse.body).toMatchObject({ code: 'PROBLEM_NOT_FOUND' });
      await expectNoSubmissions();
    });
  });

  describe('Access to one Problem', () => {
    /** Every route of one Problem, each asked as `inputDevice`. */
    const PROBLEM_ROUTES = [
      [
        'GET /problems/:id',
        (inputDevice: TestAgent, problemId: number) =>
          inputDevice.get(`/api/problems/${problemId}`),
      ],
      [
        'GET /problems/:id/statement-pdfs/:sha1',
        (inputDevice: TestAgent, problemId: number) =>
          inputDevice.get(
            `/api/problems/${problemId}/statement-pdfs/${'0'.repeat(40)}`,
          ),
      ],
      [
        'GET /problems/:id/submissions',
        (inputDevice: TestAgent, problemId: number) =>
          inputDevice.get(`/api/problems/${problemId}/submissions`),
      ],
      [
        'POST /problems/:id/submissions',
        (inputDevice: TestAgent, problemId: number) =>
          upload(inputDevice, problemId),
      ],
    ] as const;

    it.each(PROBLEM_ROUTES)(
      '%s answers the same PROBLEM_NOT_FOUND whatever hides the Problem',
      async (_route, request) => {
        // Given Problems opening later, assigned to Section 2 only, assigned nowhere, and in a Classroom never joined
        const { teacher, classroomId, sections, student } =
          await setUpClassroom(e2e, MINIMAL_CLASSROOM, 2);
        const inputLater = await createProblem(e2e, classroomId, 'Opens later');
        await assignProblem(e2e, classroomId, sections[0], inputLater.id, {
          opensAt: new Date('2026-11-01T10:00:00.000Z'),
        });
        const inputOtherSection = await createProblem(
          e2e,
          classroomId,
          'Section 2',
        );
        await assignProblem(
          e2e,
          classroomId,
          sections[1],
          inputOtherSection.id,
        );
        const inputUnassigned = await createProblem(
          e2e,
          classroomId,
          'Unassigned',
        );
        const inputOtherClassroomId = await createClassroom(teacher);
        const inputOtherClassroom = await createProblem(
          e2e,
          inputOtherClassroomId,
          'Not enrolled',
        );
        const inputElsewhere = await createSection(
          teacher,
          inputOtherClassroomId,
        );
        await assignProblem(
          e2e,
          inputOtherClassroomId,
          inputElsewhere,
          inputOtherClassroom.id,
        );
        // each with a statement PDF, so that its absence is never the reason for a 404
        await prismaService.Problem.where((problem) =>
          problem.id.gt(0),
        ).updateAll({ statementPdfSha1s: ['0'.repeat(40)] });
        // When the Student asks for each and for one that does not exist, and the Teacher for an opened one
        // Then all of them answer the same
        for (const [inputDevice, inputId] of [
          [student, inputLater.id],
          [student, inputOtherSection.id],
          [student, inputUnassigned.id],
          [student, inputOtherClassroom.id],
          [student, 999_999],
          [teacher, inputOtherSection.id],
        ] as const) {
          const { body: actualBody } = (await request(
            inputDevice,
            inputId,
          ).expect(404)) as { body: unknown };
          expect(actualBody).toEqual({
            code: 'PROBLEM_NOT_FOUND',
            message: 'Problem not found',
          });
        }
      },
    );
  });
});
