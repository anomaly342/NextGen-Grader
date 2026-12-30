import {
  SubmissionStatus,
  TestcaseVisibility,
  Verdict,
  type ModelRow,
} from '@repo/prisma';
import type TestAgent from 'supertest/lib/agent';
import type { SectionDto } from '@/classrooms/sections/dto';
import { PrismaService } from '@/prisma/prisma.service';
import type { SubmissionDto } from '@/submissions/dto';
import { createE2eApp } from './support/e2e-app.util';
import { expectErrorCode } from './support/expect-error-code.util';
import { getUserId } from './support/get-user-id.util';
import type { E2eApp } from './support/interfaces';
import { setUpProblem } from './support/set-up-problem.util';
import { signInStudent } from './support/sign-in-student.util';
import { storeText } from './support/store-text.util';

const SOURCE = 'int main() { return 0; }\n';

describe('Submissions (e2e)', () => {
  let e2e: E2eApp;
  let prismaService: PrismaService;

  /** Another Student, enrolled in `section`. */
  const joinSection = async (
    section: Pick<SectionDto, 'joinCode'>,
  ): Promise<TestAgent> => {
    const other = await signInStudent(e2e, 's6601087654321@email.kmutnb.ac.th');
    await other
      .post('/api/classrooms/join')
      .send({ joinCode: section.joinCode })
      .expect(201);
    return other;
  };

  /** A Submission as the judge leaves it, with a Result for each verdict in test case order; the program printed `output` on each. */
  const createSubmission = async (
    userId: number,
    problemId: number,
    changes: Partial<ModelRow<'Submission'>>,
    verdicts: readonly (Verdict | null)[] = [],
    output = '3\n',
  ): Promise<number> => {
    const sourceDigest = await storeText(e2e, SOURCE);
    const { id: submissionId } = await prismaService.Submission.create({
      userId,
      problemId,
      sourceDigest,
      createdAt: new Date('2026-10-20T16:00:00.000Z'),
      ...changes,
    });
    const testcases = await prismaService.Testcase.where({ problemId })
      .orderBy((testcase) => testcase.position.asc())
      .all();
    for (const [i, verdict] of verdicts.entries()) {
      if (verdict === null) continue;
      const outputDigest = await storeText(e2e, output);
      await prismaService.Result.create({
        submissionId,
        testcaseId: testcases[i].id,
        verdict,
        timeMs: 12,
        memoryKb: 3277,
        outputDigest,
      });
    }
    return submissionId;
  };

  beforeAll(async () => {
    // Uploads must stay QUEUED, even on a machine set up for judge.e2e-spec.ts.
    delete process.env['JUDGE_VMS'];
    e2e = await createE2eApp();
    prismaService = e2e.app.get(PrismaService);
  });

  beforeEach(async () => {
    await e2e.resetState();
  });

  afterAll(async () => {
    await e2e.close();
  });

  describe('GET /submissions/:id', () => {
    it('shows my judged Submission, with input and outputs on Sample test cases only', async () => {
      // Given my Submission that passed the Sample and the last test case
      const { student, studentId, classroomId, problemId } =
        await setUpProblem(e2e);
      const inputId = await createSubmission(
        studentId,
        problemId,
        { status: SubmissionStatus.DONE },
        [Verdict.ACCEPTED, Verdict.WRONG_ANSWER, Verdict.ACCEPTED],
      );
      // When I open it
      const actualResponse = await student
        .get(`/api/submissions/${inputId}`)
        .expect(200);
      // Then every test case has its verdict and points, and only the Sample one its data
      expect(actualResponse.body).toEqual({
        id: inputId,
        status: 'DONE',
        createdAt: '2026-10-20T16:00:00.000Z',
        score: 75,
        rawScore: 75,
        isLate: false,
        compilerMessage: null,
        // This API has no Worker; it says so whatever the status.
        hasHealthyWorker: false,
        problem: {
          id: problemId,
          title: 'A + B',
          maxScore: 100,
          timeLimitMs: 1000,
          memoryLimitMb: 256,
          allowLateSubmissions: false,
          latePenaltyPct: 0,
        },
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
            points: 25,
            timeLimitMs: null,
            memoryLimitMb: null,
            input: { text: '1 2\n', isCut: false },
            output: { text: '3\n', isCut: false },
            result: {
              verdict: 'ACCEPTED',
              earnedPoints: 25,
              timeMs: 12,
              memoryKb: 3277,
              output: { text: '3\n', isCut: false },
            },
          },
          {
            position: 2,
            visibility: 'HIDDEN',
            points: 25,
            timeLimitMs: null,
            memoryLimitMb: null,
            input: null,
            output: null,
            result: {
              verdict: 'WRONG_ANSWER',
              earnedPoints: 0,
              timeMs: 12,
              memoryKb: 3277,
              output: null,
            },
          },
          {
            position: 3,
            visibility: 'HIDDEN',
            points: 50,
            timeLimitMs: 3000,
            memoryLimitMb: 512,
            input: null,
            output: null,
            result: {
              verdict: 'ACCEPTED',
              earnedPoints: 50,
              timeMs: 12,
              memoryKb: 3277,
              output: null,
            },
          },
        ],
      });
    });

    it('cuts a long Sample input and output short, at a whole character', async () => {
      // Given a 9 KB input and output, with a 3-byte character across the cut
      const inputText = `${'x'.repeat(4095)}ก${'y'.repeat(5000)}`;
      const { student, studentId, problemId } = await setUpProblem(
        e2e,
        {},
        inputText,
      );
      const inputId = await createSubmission(
        studentId,
        problemId,
        { status: SubmissionStatus.DONE },
        [Verdict.WRONG_ANSWER],
        inputText,
      );
      // When I open the Submission
      const { body: actualBody } = (await student
        .get(`/api/submissions/${inputId}`)
        .expect(200)) as { body: SubmissionDto };
      // Then each comes back as its first few KB, marked as cut
      const expectedText = { text: 'x'.repeat(4095), isCut: true };
      const [actualSample] = actualBody.testcases;
      expect(actualSample.input).toEqual(expectedText);
      expect(actualSample.result?.output).toEqual(expectedText);
    });

    it('hides my output on a Sample test case that was made Hidden after judging', async () => {
      // Given a Submission judged while its first test case was a Sample
      const { student, studentId, problemId } = await setUpProblem(e2e);
      const inputId = await createSubmission(
        studentId,
        problemId,
        { status: SubmissionStatus.DONE },
        [Verdict.ACCEPTED],
      );
      await prismaService.Testcase.where({ problemId, position: 1 }).update({
        visibility: TestcaseVisibility.HIDDEN,
      });
      // When I open it
      const { body: actualBody } = (await student
        .get(`/api/submissions/${inputId}`)
        .expect(200)) as { body: SubmissionDto };
      // Then I see the verdict, not what my program printed
      expect(actualBody.testcases[0].result).toMatchObject({
        verdict: 'ACCEPTED',
        output: null,
      });
    });

    it('takes the late penalty off the score and keeps the raw score', async () => {
      // Given a full-score Submission sent after a late time that costs 20%
      const { student, studentId, problemId } = await setUpProblem(e2e, {
        lateAfter: new Date('2026-10-20T15:00:00.000Z'),
        allowLateSubmissions: true,
        latePenaltyPct: 20,
      });
      const inputId = await createSubmission(
        studentId,
        problemId,
        { status: SubmissionStatus.DONE },
        [Verdict.ACCEPTED, Verdict.ACCEPTED, Verdict.ACCEPTED],
      );
      // When I open it
      const { body: actualBody } = (await student
        .get(`/api/submissions/${inputId}`)
        .expect(200)) as { body: SubmissionDto };
      // Then I see both scores and the rule that explains them
      expect(actualBody).toMatchObject({
        score: 80,
        rawScore: 100,
        isLate: true,
        problem: { allowLateSubmissions: true, latePenaltyPct: 20 },
      });
    });

    it('gives a Judge error no score, but the points of each test case that was judged', async () => {
      // Given a Judge error that judged only the Sample (25 points) and the last test case (50)
      const { student, studentId, problemId } = await setUpProblem(e2e);
      const inputId = await createSubmission(
        studentId,
        problemId,
        { status: SubmissionStatus.JUDGE_ERROR },
        [Verdict.ACCEPTED, null, Verdict.ACCEPTED],
      );
      // When I open it
      const { body: actualBody } = (await student
        .get(`/api/submissions/${inputId}`)
        .expect(200)) as { body: SubmissionDto };
      // Then I see their points, no score, and which test case has no Result
      expect(actualBody).toMatchObject({ score: null, rawScore: null });
      expect(
        actualBody.testcases.map(({ result }) => result?.earnedPoints ?? null),
      ).toEqual([25, null, 50]);
    });

    it('says that no judge is running while my Submission is queued', async () => {
      // Given a queued Submission on an API with no Worker
      const { student, studentId, problemId } = await setUpProblem(e2e);
      const inputId = await createSubmission(studentId, problemId, {});
      // When I open it
      const { body: actualBody } = (await student
        .get(`/api/submissions/${inputId}`)
        .expect(200)) as { body: SubmissionDto };
      // Then the page can say why nothing happens
      expect(actualBody).toMatchObject({
        status: 'QUEUED',
        hasHealthyWorker: false,
      });
    });
  });

  describe('GET /submissions/:id/source', () => {
    it('downloads the uploaded code as a file the compiler would take', async () => {
      // Given my Submission in a C++ Classroom
      const { student, studentId, problemId } = await setUpProblem(e2e);
      const inputId = await createSubmission(studentId, problemId, {});
      // When I download its source
      const actualResponse = await student
        .get(`/api/submissions/${inputId}/source`)
        .expect(200);
      // Then it is what I uploaded, never shown as a page
      expect(actualResponse.text).toBe(SOURCE);
      expect(actualResponse.headers).toMatchObject({
        'content-type': 'text/plain; charset=utf-8',
        'content-disposition': 'attachment; filename="Main.cpp"',
      });
    });
  });

  describe('access', () => {
    it.each(['', '/source'])(
      "GET /submissions/:id%s is 404 SUBMISSION_NOT_FOUND for someone else's",
      async (path) => {
        // Given a classmate's Submission to a Problem I can open too
        const { student, sections, problemId } = await setUpProblem(e2e);
        const inputClassmate = await joinSection(sections[0]);
        const inputClassmateId = await getUserId(inputClassmate);
        const inputId = await createSubmission(inputClassmateId, problemId, {});
        // When I open it, then it does not exist for me
        await expectErrorCode(
          student.get(`/api/submissions/${inputId}${path}`),
          404,
          'SUBMISSION_NOT_FOUND',
        );
      },
    );

    it.each(['', '/source'])(
      'GET /submissions/:id%s is 404 PROBLEM_NOT_FOUND once its Problem is taken off my Section',
      async (path) => {
        // Given my Submission to a Problem my Section no longer has
        const { student, studentId, problemId } = await setUpProblem(e2e);
        const inputId = await createSubmission(studentId, problemId, {});
        await prismaService.SectionProblem.where({ problemId }).delete();
        // When I open it, then it answers like the Problem itself
        await expectErrorCode(
          student.get(`/api/submissions/${inputId}${path}`),
          404,
          'PROBLEM_NOT_FOUND',
        );
      },
    );
  });
});
