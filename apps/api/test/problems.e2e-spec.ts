import {
  ProblemKind,
  SubmissionStatus,
  Verdict,
  type ModelRow,
} from '@repo/prisma';
import type TestAgent from 'supertest/lib/agent';
import type { ProblemsDto } from '@/problems/dto';
import type { SectionDto } from '@/classrooms/sections/dto';
import { FsObjectsService } from '@/prisma/fs-objects.service';
import { PrismaService } from '@/prisma/prisma.service';
import { createClassroom } from './support/create-classroom.util';
import { createSection } from './support/create-section.util';
import { createE2eApp } from './support/e2e-app.util';
import { MINIMAL_CLASSROOM } from './support/e2e-data.constants';
import { expectErrorCode } from './support/expect-error-code.util';
import { getUserId } from './support/get-user-id.util';
import type { E2eApp } from './support/interfaces';
import { signInStudent } from './support/sign-in-student.util';
import { signInTeacher } from './support/sign-in-teacher.util';

const TEACHER_EMAIL = 'somsak.t@kmutnb.ac.th';
const STUDENT_EMAIL = 's6601012345678@email.kmutnb.ac.th';

/** Before the fake clock's start (2026-11-01T09:00Z), so the assignment is open. */
const OPENED_AT = new Date('2026-10-01T00:00:00.000Z');

/** A late time, and Submission times on either side of it. */
const LATE_AFTER = new Date('2026-10-20T16:59:00.000Z');
const BEFORE_LATE = new Date('2026-10-20T16:00:00.000Z');
const AFTER_LATE = new Date('2026-10-21T03:00:00.000Z');

describe('Section Problems (e2e)', () => {
  let e2e: E2eApp;
  let prismaService: PrismaService;
  let fsObjectsService: FsObjectsService;

  /** A Teacher's Classroom with `sectionCount` Sections and a Student in Section 1. */
  const setUpClassroom = async (
    inputClassroom: object = MINIMAL_CLASSROOM,
    sectionCount = 1,
  ): Promise<{
    teacher: TestAgent;
    classroomId: number;
    sections: SectionDto[];
    student: TestAgent;
    studentId: number;
  }> => {
    const teacher = await signInTeacher(e2e, TEACHER_EMAIL);
    const classroomId = await createClassroom(teacher, inputClassroom);
    const sections: SectionDto[] = [];
    for (let i = 0; i < sectionCount; i += 1) {
      sections.push(await createSection(teacher, classroomId));
    }
    const student = await signInStudent(e2e, STUDENT_EMAIL);
    await student
      .post('/api/classrooms/join')
      .send({ joinCode: sections[0].joinCode })
      .expect(201);
    return {
      teacher,
      classroomId,
      sections,
      student,
      studentId: await getUserId(student),
    };
  };

  /** The answer of GET …/sections/:sectionNumber/problems for `inputDevice`, which must be 200. */
  const listProblems = async (
    inputDevice: TestAgent,
    classroomId: number,
    sectionNumber = 1,
  ): Promise<ProblemsDto> => {
    const { body } = (await inputDevice
      .get(`/api/classrooms/${classroomId}/sections/${sectionNumber}/problems`)
      .expect(200)) as { body: ProblemsDto };
    return body;
  };

  /** A Problem in the Classroom's pool with two test cases of weight 1. */
  const createProblem = async (
    classroomId: number,
    title: string,
    maxScore = 100,
  ): Promise<ModelRow<'Problem'>> => {
    const problem = await prismaService.Problem.create({
      classroomId,
      title,
      statement: 'Solve it.',
      maxScore,
    });
    const digest = await fsObjectsService.store(
      new TextEncoder().encode('1\n'),
      'e2e data',
    );
    for (const position of [1, 2]) {
      await prismaService.Testcase.create({
        problemId: problem.id,
        position,
        inputDigest: digest,
        outputDigest: digest,
      });
    }
    return problem;
  };

  /**
   * A Submission written as the judge leaves it: `verdicts` are the two test
   * cases' Results (none unless DONE), `rawScore` the score before late rules.
   */
  const createSubmission = async (
    userId: number,
    problemId: number,
    {
      createdAt,
      status = SubmissionStatus.DONE,
      rawScore,
      verdicts = [],
    }: {
      createdAt: Date;
      status?: SubmissionStatus;
      rawScore: number | null;
      verdicts?: readonly Verdict[];
    },
  ): Promise<void> => {
    const sourceDigest = await fsObjectsService.store(
      new TextEncoder().encode(`// ${createdAt.toISOString()}\n`),
      'e2e source',
    );
    const submission = await prismaService.Submission.create({
      userId,
      problemId,
      sourceDigest,
      status,
      rawScore,
      createdAt,
    });
    const testcases = await prismaService.Testcase.where({ problemId })
      .orderBy((testcase) => testcase.position.asc())
      .all();
    for (const [i, verdict] of verdicts.entries()) {
      await prismaService.Result.create({
        submissionId: submission.id,
        testcaseId: testcases[i].id,
        verdict,
        timeMs: 10,
        memoryKb: 1024,
      });
    }
  };

  /** Assigns a Problem to a Section, open since `OPENED_AT` unless `changes` say otherwise. */
  const assignProblem = async (
    classroomId: number,
    section: SectionDto,
    problemId: number,
    changes: Partial<ModelRow<'SectionProblem'>> = {},
  ): Promise<void> => {
    await prismaService.SectionProblem.create({
      classroomId,
      sectionId: section.id,
      problemId,
      problemKind: ProblemKind.MANDATORY,
      position: 1,
      opensAt: OPENED_AT,
      ...changes,
    });
  };

  beforeAll(async () => {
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
      const { classroomId, sections, student } = await setUpClassroom();
      const inputProblem = await createProblem(classroomId, 'Lab 1: Hello');
      await assignProblem(classroomId, sections[0], inputProblem.id, {
        lateAfter: new Date('2026-11-08T16:59:00.000Z'),
      });
      // When the Student lists their Section's Problems
      const actualBody = await listProblems(student, classroomId);
      // Then it is there, not tried, with no score yet
      expect(actualBody).toEqual({
        gradingMode: 'ALL_MANDATORY',
        optionalTarget: null,
        optionalPoints: null,
        items: [
          {
            problemId: inputProblem.id,
            problemKind: 'MANDATORY',
            position: 1,
            title: 'Lab 1: Hello',
            lateAfter: '2026-11-08T16:59:00.000Z',
            maxScore: 100,
            bestScore: null,
            progress: 'NOT_TRIED',
            isSolvedLate: false,
          },
        ],
      });
    });

    it('gives the highest score of several Tries, and Tried when none passed every test case', async () => {
      // Given three on-time Submissions that each failed a test case
      const { classroomId, sections, student, studentId } =
        await setUpClassroom();
      const inputProblem = await createProblem(classroomId, 'Lab 2');
      await assignProblem(classroomId, sections[0], inputProblem.id);
      for (const [hour, rawScore] of [
        [1, 20],
        [2, 50],
        [3, 0],
      ]) {
        await createSubmission(studentId, inputProblem.id, {
          createdAt: new Date(`2026-10-10T0${hour}:00:00.000Z`),
          rawScore,
          verdicts: [Verdict.ACCEPTED, Verdict.WRONG_ANSWER],
        });
      }
      // When the Student lists their Section's Problems
      const actualBody = await listProblems(student, classroomId);
      // Then the best of them counts, and the Problem is Tried
      expect(actualBody.items).toMatchObject([
        { bestScore: 50, progress: 'TRIED', isSolvedLate: false },
      ]);
    });

    it('is Solved once a Try passed every test case', async () => {
      // Given a failed Try, then one that passed both test cases
      const { classroomId, sections, student, studentId } =
        await setUpClassroom();
      const inputProblem = await createProblem(classroomId, 'Lab 3');
      await assignProblem(classroomId, sections[0], inputProblem.id);
      await createSubmission(studentId, inputProblem.id, {
        createdAt: new Date('2026-10-10T01:00:00.000Z'),
        rawScore: 50,
        verdicts: [Verdict.ACCEPTED, Verdict.TIME_LIMIT],
      });
      await createSubmission(studentId, inputProblem.id, {
        createdAt: new Date('2026-10-10T02:00:00.000Z'),
        rawScore: 100,
        verdicts: [Verdict.ACCEPTED, Verdict.ACCEPTED],
      });
      // When the Student lists their Section's Problems
      const actualBody = await listProblems(student, classroomId);
      // Then the Problem is Solved with full points
      expect(actualBody.items).toMatchObject([
        { bestScore: 100, progress: 'SOLVED' },
      ]);
    });

    it('is Tried, not Solved, when a judged Try has no Results', async () => {
      // Given a judged Submission whose Results are all gone (its test cases were deleted)
      const { classroomId, sections, student, studentId } =
        await setUpClassroom();
      const inputProblem = await createProblem(classroomId, 'Lab 3b');
      await assignProblem(classroomId, sections[0], inputProblem.id);
      await createSubmission(studentId, inputProblem.id, {
        createdAt: new Date('2026-10-10T01:00:00.000Z'),
        rawScore: 0,
      });
      // When the Student lists their Section's Problems
      const actualBody = await listProblems(student, classroomId);
      // Then a Try with nothing passed does not make it Solved
      expect(actualBody.items).toMatchObject([
        { bestScore: 0, progress: 'TRIED', isSolvedLate: false },
      ]);
    });

    it('does not count a Compile error or a Judge error as a Try', async () => {
      // Given only a Compile error and a Judge error
      const { classroomId, sections, student, studentId } =
        await setUpClassroom();
      const inputProblem = await createProblem(classroomId, 'Lab 4');
      await assignProblem(classroomId, sections[0], inputProblem.id);
      await createSubmission(studentId, inputProblem.id, {
        createdAt: new Date('2026-10-10T01:00:00.000Z'),
        status: SubmissionStatus.COMPILE_ERROR,
        rawScore: null,
      });
      await createSubmission(studentId, inputProblem.id, {
        createdAt: new Date('2026-10-10T02:00:00.000Z'),
        status: SubmissionStatus.JUDGE_ERROR,
        rawScore: null,
        verdicts: [Verdict.ACCEPTED],
      });
      // When the Student lists their Section's Problems
      const actualBody = await listProblems(student, classroomId);
      // Then the Problem is still Not tried
      expect(actualBody.items).toMatchObject([
        { bestScore: null, progress: 'NOT_TRIED' },
      ]);
    });

    it('takes the late penalty off a late Try while late Submissions are allowed', async () => {
      // Given a 20% late penalty, and a full-score Try after the late time
      const { classroomId, sections, student, studentId } =
        await setUpClassroom();
      const inputProblem = await createProblem(classroomId, 'Lab 5');
      await assignProblem(classroomId, sections[0], inputProblem.id, {
        lateAfter: LATE_AFTER,
        allowLateSubmissions: true,
        latePenaltyPct: 20,
      });
      await createSubmission(studentId, inputProblem.id, {
        createdAt: AFTER_LATE,
        rawScore: 100,
        verdicts: [Verdict.ACCEPTED, Verdict.ACCEPTED],
      });
      // When the Student lists their Section's Problems
      const actualBody = await listProblems(student, classroomId);
      // Then it is Solved, worth 100 × 0.8
      expect(actualBody.items).toMatchObject([
        {
          bestScore: 80,
          progress: 'SOLVED',
          isSolvedLate: false,
        },
      ]);
    });

    it('scores a late Try 0 while late Submissions are not allowed', async () => {
      // Given late Submissions not allowed, and a partly passing Try after the late time
      const { classroomId, sections, student, studentId } =
        await setUpClassroom();
      const inputProblem = await createProblem(classroomId, 'Lab 6');
      await assignProblem(classroomId, sections[0], inputProblem.id, {
        lateAfter: LATE_AFTER,
        allowLateSubmissions: false,
        latePenaltyPct: 20,
      });
      await createSubmission(studentId, inputProblem.id, {
        createdAt: AFTER_LATE,
        rawScore: 50,
        verdicts: [Verdict.ACCEPTED, Verdict.WRONG_ANSWER],
      });
      // When the Student lists their Section's Problems
      const actualBody = await listProblems(student, classroomId);
      // Then the Try counts as Tried but scores 0
      expect(actualBody.items).toMatchObject([
        { bestScore: 0, progress: 'TRIED', isSolvedLate: false },
      ]);
    });

    it('flags a Problem Solved only by late work that scores 0, with the on-time Best score', async () => {
      // Given late Submissions not allowed, a partial Try on time and a full Try after the late time
      const { classroomId, sections, student, studentId } =
        await setUpClassroom();
      const inputProblem = await createProblem(classroomId, 'Lab 7');
      await assignProblem(classroomId, sections[0], inputProblem.id, {
        lateAfter: LATE_AFTER,
        allowLateSubmissions: false,
      });
      await createSubmission(studentId, inputProblem.id, {
        createdAt: BEFORE_LATE,
        rawScore: 50,
        verdicts: [Verdict.ACCEPTED, Verdict.RUNTIME_ERROR],
      });
      await createSubmission(studentId, inputProblem.id, {
        createdAt: AFTER_LATE,
        rawScore: 100,
        verdicts: [Verdict.ACCEPTED, Verdict.ACCEPTED],
      });
      // When the Student lists their Section's Problems
      const actualBody = await listProblems(student, classroomId);
      // Then it is Solved, flagged, and worth what the on-time Try earned
      expect(actualBody.items).toMatchObject([
        { bestScore: 50, progress: 'SOLVED', isSolvedLate: true },
      ]);
    });

    it("lists only the Section's assignments, Mandatory then Optional, each in the Teacher's order", async () => {
      // Given a Mandatory and Optional Classroom whose Problems were assigned out of order
      const { classroomId, sections, student } = await setUpClassroom(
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
        const inputProblem = await createProblem(classroomId, title);
        await assignProblem(classroomId, sections[0], inputProblem.id, {
          problemKind,
          position,
        });
      }
      const inputOtherProblem = await createProblem(
        classroomId,
        'Section 2 only',
      );
      await assignProblem(classroomId, sections[1], inputOtherProblem.id);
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
        await setUpClassroom({
          ...MINIMAL_CLASSROOM,
          gradingMode: 'MANDATORY_AND_OPTIONAL',
          optionalPoints: 5,
          optionalTarget: 300,
        });
      for (const [title, problemKind, rawScore] of [
        ['Optional A', ProblemKind.OPTIONAL, 120],
        ['Optional B', ProblemKind.OPTIONAL, 150],
        ['Mandatory A', ProblemKind.MANDATORY, 100],
      ] as const) {
        const inputProblem = await createProblem(classroomId, title);
        await assignProblem(classroomId, sections[0], inputProblem.id, {
          problemKind,
        });
        await createSubmission(studentId, inputProblem.id, {
          createdAt: BEFORE_LATE,
          rawScore,
        });
      }
      // When the Student lists their Section's Problems
      const actualBody = await listProblems(student, classroomId);
      // Then only the Optional Best scores count
      expect(actualBody.optionalPoints).toBe(270);
    });

    it('caps the Optional points at the Optional target', async () => {
      // Given Optional Best scores of 200 and 150 against a target of 300
      const { classroomId, sections, studentId, student } =
        await setUpClassroom({
          ...MINIMAL_CLASSROOM,
          gradingMode: 'MANDATORY_AND_BONUS',
          optionalPoints: 5,
          optionalTarget: 300,
        });
      for (const [title, rawScore] of [
        ['Optional A', 200],
        ['Optional B', 150],
      ] as const) {
        const inputProblem = await createProblem(classroomId, title);
        await assignProblem(classroomId, sections[0], inputProblem.id, {
          problemKind: ProblemKind.OPTIONAL,
        });
        await createSubmission(studentId, inputProblem.id, {
          createdAt: BEFORE_LATE,
          rawScore,
        });
      }
      // When the Student lists their Section's Problems
      const actualBody = await listProblems(student, classroomId);
      // Then the Optional points stop at the target
      expect(actualBody.optionalPoints).toBe(300);
    });

    it('gives 0 Optional points with an Optional target but no opened assignment', async () => {
      // Given a Classroom with an Optional target whose only Problem opens later
      const { classroomId, sections, student } = await setUpClassroom({
        ...MINIMAL_CLASSROOM,
        gradingMode: 'MANDATORY_AND_OPTIONAL',
        optionalPoints: 5,
        optionalTarget: 300,
      });
      const inputProblem = await createProblem(classroomId, 'Later');
      await assignProblem(classroomId, sections[0], inputProblem.id, {
        problemKind: ProblemKind.OPTIONAL,
        opensAt: new Date('2026-11-01T10:00:00.000Z'),
      });
      // When the Student lists their Section's Problems
      const actualBody = await listProblems(student, classroomId);
      // Then there are no items and the Optional points are 0
      expect(actualBody).toMatchObject({
        optionalTarget: 300,
        optionalPoints: 0,
        items: [],
      });
    });

    it('gives null Optional points in an all-Mandatory Classroom with no opened assignment', async () => {
      // Given an all-Mandatory Classroom with nothing assigned
      const { classroomId, student } = await setUpClassroom();
      // When the Student lists their Section's Problems
      const actualBody = await listProblems(student, classroomId);
      // Then the Optional points are null, like the target
      expect(actualBody).toMatchObject({
        optionalTarget: null,
        optionalPoints: null,
        items: [],
      });
    });

    it('leaves out a Problem that opens later, and shows it once it opens', async () => {
      // Given a Problem that opens an hour after now
      const { classroomId, sections, student } = await setUpClassroom();
      const inputProblem = await createProblem(classroomId, 'Lab 9');
      await assignProblem(classroomId, sections[0], inputProblem.id, {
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
        MINIMAL_CLASSROOM,
        2,
      );
      const inputProblem = await createProblem(classroomId, 'Section 2 only');
      await assignProblem(classroomId, sections[1], inputProblem.id);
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
      const { teacher, student } = await setUpClassroom();
      const inputId = await createClassroom(teacher);
      const inputSection = await createSection(teacher, inputId);
      const inputProblem = await createProblem(inputId, 'Not yours');
      await assignProblem(inputId, inputSection, inputProblem.id);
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
        await setUpClassroom(MINIMAL_CLASSROOM, 2);
      const inputProblem = await createProblem(classroomId, 'Lab 8');
      await assignProblem(classroomId, sections[0], inputProblem.id, {
        lateAfter: LATE_AFTER,
        allowLateSubmissions: false,
      });
      await assignProblem(classroomId, sections[1], inputProblem.id, {
        lateAfter: new Date('2026-10-23T16:59:00.000Z'),
        allowLateSubmissions: false,
      });
      await createSubmission(studentId, inputProblem.id, {
        createdAt: AFTER_LATE,
        rawScore: 100,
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
          progress: 'SOLVED',
          isSolvedLate: false,
        },
      ]);
    });
  });
});
