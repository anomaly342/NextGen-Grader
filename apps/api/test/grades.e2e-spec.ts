import { ProblemKind, Verdict, type ModelRow } from '@repo/prisma';
import type TestAgent from 'supertest/lib/agent';
import type { SectionDto } from '@/classrooms/sections/dto';
import type { GradesDto } from '@/grades/dto';
import { PrismaService } from '@/prisma/prisma.service';
import type { SubmissionItemDto } from '@/submissions/dto';
import { assignProblem } from './support/assign-problem.util';
import { createProblem } from './support/create-problem.util';
import { createSubmission } from './support/create-submission.util';
import { createE2eApp } from './support/e2e-app.util';
import {
  AFTER_LATE,
  BEFORE_LATE,
  LATE_AFTER,
  MINIMAL_CLASSROOM,
} from './support/e2e-data.constants';
import { expectErrorCode } from './support/expect-error-code.util';
import { getSubmission } from './support/get-submission.util';
import type { E2eApp } from './support/interfaces';
import { listProblems } from './support/list-problems.util';
import { setUpClassroom } from './support/set-up-classroom.util';

/** 15 Mandatory points plus 5 Optional ones for 300 Optional pts. */
const OPTIONAL_CLASSROOM = {
  ...MINIMAL_CLASSROOM,
  gradingMode: 'MANDATORY_AND_OPTIONAL',
  mandatoryPoints: 15,
  optionalPoints: 5,
  optionalTarget: 300,
} as const;

/** Results of a Problem's two test cases. */
const ALL_PASSED = [Verdict.ACCEPTED, Verdict.ACCEPTED] as const;
const FIRST_PASSED = [Verdict.ACCEPTED, Verdict.WRONG_ANSWER] as const;

describe('Grades (e2e)', () => {
  let e2e: E2eApp;

  /** The answer of GET …/sections/:sectionNumber/grades for `inputDevice`, which must be 200. */
  const getGrades = async (
    inputDevice: TestAgent,
    classroomId: number,
    sectionNumber = 1,
  ): Promise<GradesDto> => {
    const { body } = (await inputDevice
      .get(`/api/classrooms/${classroomId}/sections/${sectionNumber}/grades`)
      .expect(200)) as { body: GradesDto };
    return body;
  };

  /** A Problem assigned to `section`, with one Submission of `userId` per entry of `tries`; returns its id. */
  const addProblem = async (
    section: SectionDto,
    classroomId: number,
    {
      title,
      maxScore = 100,
      weights,
      userId = 0,
      tries = [],
      ...assignment
    }: Partial<ModelRow<'SectionProblem'>> & {
      title: string;
      maxScore?: number;
      weights?: readonly number[];
      userId?: number;
      tries?: readonly {
        createdAt: Date;
        verdicts: readonly Verdict[];
      }[];
    },
  ): Promise<number> => {
    const { id } = await createProblem(
      e2e,
      classroomId,
      title,
      maxScore,
      weights,
    );
    await assignProblem(e2e, classroomId, section, id, assignment);
    for (const tryFields of tries) {
      await createSubmission(e2e, userId, id, tryFields);
    }
    return id;
  };

  beforeAll(async () => {
    e2e = await createE2eApp();
  });

  beforeEach(async () => {
    await e2e.resetState();
  });

  afterAll(async () => {
    await e2e.close();
  });

  describe('GET /classrooms/:id/sections/:sectionNumber/grades', () => {
    it('adds the Mandatory and Optional shares to a total in Mandatory-and-optional', async () => {
      // Given Mandatory Best scores of 100 / 100 and 140 / 200, and an Optional one of 192 against a target of 300
      const { classroomId, sections, student, studentId } =
        await setUpClassroom(e2e, OPTIONAL_CLASSROOM);
      const inputOptionalId = await addProblem(sections[0], classroomId, {
        title: 'Optional A',
        problemKind: ProblemKind.OPTIONAL,
        maxScore: 200,
        weights: [24, 1],
        userId: studentId,
        tries: [{ createdAt: BEFORE_LATE, verdicts: FIRST_PASSED }],
      });
      const inputSecondId = await addProblem(sections[0], classroomId, {
        title: 'Mandatory B',
        position: 2,
        maxScore: 200,
        weights: [7, 3],
        userId: studentId,
        tries: [{ createdAt: BEFORE_LATE, verdicts: FIRST_PASSED }],
      });
      const inputFirstId = await addProblem(sections[0], classroomId, {
        title: 'Mandatory A',
        lateAfter: LATE_AFTER,
        allowLateSubmissions: true,
        userId: studentId,
        tries: [{ createdAt: BEFORE_LATE, verdicts: ALL_PASSED }],
      });
      // When the Student opens their grades
      const actualBody = await getGrades(student, classroomId);
      // Then 240 / 300 × 15 = 12 and 192 / 300 × 5 = 3.2 make 15.2, over the rows in the Teacher's order
      expect(actualBody).toEqual({
        gradingMode: 'MANDATORY_AND_OPTIONAL',
        mandatoryPoints: 15,
        mandatoryShare: 12,
        optional: { points: 5, target: 300, share: 3.2 },
        total: 15.2,
        items: [
          {
            problemId: inputFirstId,
            problemKind: 'MANDATORY',
            position: 1,
            title: 'Mandatory A',
            maxScore: 100,
            bestScore: 100,
            status: 'SOLVED',
          },
          {
            problemId: inputSecondId,
            problemKind: 'MANDATORY',
            position: 2,
            title: 'Mandatory B',
            maxScore: 200,
            bestScore: 140,
            status: 'TRIED',
          },
          {
            problemId: inputOptionalId,
            problemKind: 'OPTIONAL',
            position: 1,
            title: 'Optional A',
            maxScore: 200,
            bestScore: 192,
            status: 'TRIED',
          },
        ],
      });
    });

    it('leaves a Mandatory Problem that has not opened out of the share and the items', async () => {
      // Given a solved Problem of 100 pts and one of 50 pts that opens in an hour
      const { classroomId, sections, student, studentId } =
        await setUpClassroom(e2e, OPTIONAL_CLASSROOM);
      await addProblem(sections[0], classroomId, {
        title: 'Opened',
        userId: studentId,
        tries: [{ createdAt: BEFORE_LATE, verdicts: ALL_PASSED }],
      });
      await addProblem(sections[0], classroomId, {
        title: 'Secret title',
        position: 2,
        maxScore: 50,
        opensAt: new Date('2026-11-01T10:00:00.000Z'),
      });
      // When the Student opens their grades
      const actualBody = await getGrades(student, classroomId);
      // Then the share is 100 / 100 × 15 = 15, from the opened Problem alone
      expect(actualBody.mandatoryShare).toBe(15);
      expect(actualBody.items).toMatchObject([{ title: 'Opened' }]);
    });

    it('counts an Optional Best score on neither tab until its Problem opens, then on both', async () => {
      // Given Optional Best scores of 90 on an opened Problem and 120 on one that opens in an hour, against a target of 300
      const { classroomId, sections, student, studentId } =
        await setUpClassroom(e2e, OPTIONAL_CLASSROOM);
      await addProblem(sections[0], classroomId, {
        title: 'Opened',
        problemKind: ProblemKind.OPTIONAL,
        weights: [9, 1],
        userId: studentId,
        tries: [{ createdAt: BEFORE_LATE, verdicts: FIRST_PASSED }],
      });
      await addProblem(sections[0], classroomId, {
        title: 'Opens later',
        problemKind: ProblemKind.OPTIONAL,
        position: 2,
        maxScore: 200,
        weights: [3, 2],
        opensAt: new Date('2026-11-01T10:00:00.000Z'),
        userId: studentId,
        tries: [{ createdAt: BEFORE_LATE, verdicts: FIRST_PASSED }],
      });
      // When the Student opens both tabs now, and again once it has opened
      const actualGradesBefore = await getGrades(student, classroomId);
      const actualProblemsBefore = await listProblems(student, classroomId);
      e2e.clock.advance(60 * 60 * 1000);
      const actualGradesAfter = await getGrades(student, classroomId);
      const actualProblemsAfter = await listProblems(student, classroomId);
      // Then both count 90 before (90 / 300 × 5 = 1.5) and 210 after (210 / 300 × 5 = 3.5)
      expect(actualGradesBefore).toMatchObject({
        optional: { share: 1.5 },
        items: [{ title: 'Opened' }],
      });
      expect(actualProblemsBefore).toMatchObject({
        optionalScore: 90,
        items: [{ title: 'Opened' }],
      });
      expect(actualGradesAfter).toMatchObject({
        optional: { share: 3.5 },
        items: [{ title: 'Opened' }, { title: 'Opens later' }],
      });
      expect(actualProblemsAfter).toMatchObject({
        optionalScore: 210,
        items: [{ title: 'Opened' }, { title: 'Opens later' }],
      });
    });

    it('caps the bonus at its points and gives no total in Mandatory-and-bonus', async () => {
      // Given a bonus worth 3 for 300 pts, and Optional Best scores of 400
      const { classroomId, sections, student, studentId } =
        await setUpClassroom(e2e, {
          ...OPTIONAL_CLASSROOM,
          gradingMode: 'MANDATORY_AND_BONUS',
          optionalPoints: 3,
        });
      await addProblem(sections[0], classroomId, { title: 'Mandatory A' });
      await addProblem(sections[0], classroomId, {
        title: 'Optional A',
        problemKind: ProblemKind.OPTIONAL,
        maxScore: 500,
        weights: [4, 1],
        userId: studentId,
        tries: [{ createdAt: BEFORE_LATE, verdicts: FIRST_PASSED }],
      });
      // When the Student opens their grades
      const actualBody = await getGrades(student, classroomId);
      // Then the bonus stops at 3, on top of the Mandatory points rather than in a total
      expect(actualBody).toMatchObject({
        gradingMode: 'MANDATORY_AND_BONUS',
        mandatoryShare: 0,
        optional: { points: 3, target: 300, share: 3 },
        total: null,
      });
    });

    it('gives 0 with nothing assigned, and no Optional part in All-mandatory', async () => {
      // Given an All-mandatory Classroom with no Problem assigned
      const { classroomId, student } = await setUpClassroom(e2e);
      // When the Student opens their grades
      const actualBody = await getGrades(student, classroomId);
      // Then the Mandatory share is 0 and there is no Optional part
      expect(actualBody).toEqual({
        gradingMode: 'ALL_MANDATORY',
        mandatoryPoints: 15,
        mandatoryShare: 0,
        optional: null,
        total: null,
        items: [],
      });
    });

    it('marks a Best score that comes from late work, and late work that no longer counts', async () => {
      // Given one Problem per way late work can turn out, in this order
      const { classroomId, sections, student, studentId } =
        await setUpClassroom(e2e);
      const inputPenalty = { allowLateSubmissions: true, latePenaltyPct: 20 };
      for (const [i, { title, rules, weights, tries }] of [
        {
          title: 'Late with a penalty',
          rules: inputPenalty,
          tries: [{ createdAt: AFTER_LATE, verdicts: ALL_PASSED }],
        },
        {
          title: 'Late with a penalty, not solved',
          rules: inputPenalty,
          tries: [{ createdAt: AFTER_LATE, verdicts: FIRST_PASSED }],
        },
        {
          // 40 on time, and 50 late, less 20%
          title: 'On time, matched by late work',
          rules: inputPenalty,
          weights: [4, 5, 1],
          tries: [
            {
              createdAt: BEFORE_LATE,
              verdicts: [
                Verdict.ACCEPTED,
                Verdict.WRONG_ANSWER,
                Verdict.WRONG_ANSWER,
              ],
            },
            {
              createdAt: AFTER_LATE,
              verdicts: [
                Verdict.WRONG_ANSWER,
                Verdict.ACCEPTED,
                Verdict.WRONG_ANSWER,
              ],
            },
          ],
        },
        {
          title: 'Solved late, late closed',
          rules: {},
          tries: [{ createdAt: AFTER_LATE, verdicts: ALL_PASSED }],
        },
        {
          title: 'On time 0, then late, late closed',
          rules: {},
          tries: [
            {
              createdAt: BEFORE_LATE,
              verdicts: [Verdict.WRONG_ANSWER, Verdict.WRONG_ANSWER],
            },
            { createdAt: AFTER_LATE, verdicts: FIRST_PASSED },
          ],
        },
      ].entries()) {
        await addProblem(sections[0], classroomId, {
          title,
          weights,
          position: i + 1,
          lateAfter: LATE_AFTER,
          userId: studentId,
          tries,
          ...rules,
        });
      }
      // When the Student opens their grades
      const actualBody = await getGrades(student, classroomId);
      // Then each row says so, and only 80 + 40 + 40 of 500 counts
      expect(actualBody.items).toMatchObject([
        { bestScore: 80, status: 'SOLVED_LATE_COUNTED' },
        { bestScore: 40, status: 'TRIED_LATE_COUNTED' },
        { bestScore: 40, status: 'TRIED' },
        { bestScore: 0, status: 'SOLVED_LATE' },
        { bestScore: 0, status: 'LATE_NOT_COUNTED' },
      ]);
      expect(actualBody.mandatoryShare).toBe(4.8);
    });

    it("works out a moved Student's grade with their new Section's assignments", async () => {
      // Given two Tries of 100, late for Section 1 (late closed) but on time for Section 2, where one Problem has not opened
      const { classroomId, sections, student, studentId } =
        await setUpClassroom(e2e, MINIMAL_CLASSROOM, 2);
      const inputOpenedId = await addProblem(sections[0], classroomId, {
        title: 'In both Sections',
        lateAfter: LATE_AFTER,
        userId: studentId,
        tries: [{ createdAt: AFTER_LATE, verdicts: ALL_PASSED }],
      });
      await assignProblem(e2e, classroomId, sections[1], inputOpenedId);
      const inputUnopenedId = await addProblem(sections[0], classroomId, {
        title: 'Opens later in Section 2',
        position: 2,
        lateAfter: LATE_AFTER,
        userId: studentId,
        tries: [{ createdAt: AFTER_LATE, verdicts: ALL_PASSED }],
      });
      await assignProblem(e2e, classroomId, sections[1], inputUnopenedId, {
        position: 2,
        opensAt: new Date('2026-11-01T10:00:00.000Z'),
      });
      await addProblem(sections[1], classroomId, {
        title: 'Section 2 only',
        position: 3,
        maxScore: 50,
      });
      // When the Student is moved to Section 2 and opens their grades
      await e2e.app
        .get(PrismaService)
        .Enrollment.where({ classroomId, userId: studentId })
        .update({ sectionId: sections[1].id });
      const actualBody = await getGrades(student, classroomId, 2);
      // Then only the Try on the opened Problem counts, in full: 100 / 150 × 15 = 10
      expect(actualBody.mandatoryShare).toBe(10);
      expect(actualBody.items).toMatchObject([
        { title: 'In both Sections', bestScore: 100, status: 'SOLVED' },
        { title: 'Section 2 only', bestScore: null, status: 'NOT_TRIED' },
      ]);
    });

    it("counts a removed Student's Submissions again once they rejoin", async () => {
      // Given a Try of 50 of 100
      const { teacher, classroomId, sections, student, studentId } =
        await setUpClassroom(e2e);
      const inputProblemId = await addProblem(sections[0], classroomId, {
        title: 'Tried before the removal',
        userId: studentId,
        tries: [{ createdAt: BEFORE_LATE, verdicts: FIRST_PASSED }],
      });
      // When a ClassroomTeacher removes the Student, who then joins again
      await teacher
        .post(`/api/classrooms/${classroomId}/students/remove`)
        .send({ userIds: [studentId] })
        .expect(200);
      await student
        .post('/api/classrooms/join')
        .send({ joinCode: sections[0].joinCode })
        .expect(201);
      // Then the Try is still there and counts: 50 / 100 × 15 = 7.5
      const actualGrades = await getGrades(student, classroomId);
      expect(actualGrades.mandatoryShare).toBe(7.5);
      expect(actualGrades.items).toMatchObject([
        { bestScore: 50, status: 'TRIED' },
      ]);
      const actualList = await student
        .get(`/api/problems/${inputProblemId}/submissions`)
        .expect(200);
      expect(actualList.body).toMatchObject([{ score: 50 }]);
    });

    it('scores a judged Submission by the current weights, here and wherever else its score is shown', async () => {
      // Given a Try that passed the first of two test cases of weight 1
      const { classroomId, sections, student, studentId } =
        await setUpClassroom(e2e);
      const inputProblemId = await addProblem(sections[0], classroomId, {
        title: 'Reweighted',
        userId: studentId,
        tries: [{ createdAt: BEFORE_LATE, verdicts: FIRST_PASSED }],
      });
      // When the passed test case's weight becomes 3
      await e2e.app
        .get(PrismaService)
        .Testcase.where({ problemId: inputProblemId, position: 1 })
        .update({ weight: 3 });
      // Then the Try is worth 3 / 4 of 100 on both tabs, in the list and on its own page
      const actualGrades = await getGrades(student, classroomId);
      const actualProblems = await listProblems(student, classroomId);
      const { body: actualList } = (await student
        .get(`/api/problems/${inputProblemId}/submissions`)
        .expect(200)) as { body: SubmissionItemDto[] };
      const actualSubmission = await getSubmission(student, actualList[0].id);
      expect(actualGrades.items).toMatchObject([{ bestScore: 75 }]);
      expect(actualProblems.items).toMatchObject([{ bestScore: 75 }]);
      expect(actualList).toMatchObject([{ score: 75 }]);
      expect(actualSubmission).toMatchObject({
        score: 75,
        rawScore: 75,
        testcases: [
          { points: 75, result: { earnedPoints: 75 } },
          { points: 25, result: { earnedPoints: 0 } },
        ],
      });
    });

    it("refuses another Section's number with FORBIDDEN", async () => {
      // Given a Student in Section 1 of a Classroom with two Sections
      const { classroomId, student } = await setUpClassroom(
        e2e,
        MINIMAL_CLASSROOM,
        2,
      );
      // When they ask for Section 2's grades
      // Then they are refused
      await expectErrorCode(
        student.get(`/api/classrooms/${classroomId}/sections/2/grades`),
        403,
        'FORBIDDEN',
      );
    });
  });
});
