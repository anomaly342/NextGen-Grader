import { getQueueToken } from '@nestjs/bullmq';
import { SchedulerRegistry } from '@nestjs/schedule';
import { SubmissionStatus, Verdict } from '@repo/prisma';
import type { Queue } from 'bullmq';
import { Client as PostgresClient } from 'pg';
import type TestAgent from 'supertest/lib/agent';
import { JUDGE_QUEUE_NAME } from '@/judge/judge.constants';
import { JudgeService } from '@/judge/judge.service';
import { PrismaService } from '@/prisma/prisma.service';
import type { SubmissionDto } from '@/submissions/dto';
import { IN_PROGRESS_STATUSES } from '@/submissions/submissions.constants';
import { createSubmission } from './support/create-submission.util';
import { createE2eApp } from './support/e2e-app.util';
import { E2E_DATABASE_URL } from './support/e2e-env.constants';
import { expectErrorCode } from './support/expect-error-code.util';
import { FakeCmsWorker } from './support/fake-cms-worker.class';
import type { E2eApp } from './support/interfaces';
import { setUpProblem } from './support/set-up-problem.util';
import { uploadSource } from './support/upload-source.util';
import { waitForIdleQueue } from './support/wait-for-idle-queue.util';

const JUDGED_TIMEOUT_MS = 3000;
const POLL_INTERVAL_MS = 20;

describe('Judge queue (e2e)', () => {
  const fakeCmsWorker = new FakeCmsWorker();
  let e2e: E2eApp;
  let queue: Queue;
  let postgresClient: PostgresClient;

  /** Runs the app's cron jobs now, instead of at the next minute. */
  const runCronJobs = async (): Promise<void> => {
    for (const cronJob of e2e.app
      .get(SchedulerRegistry)
      .getCronJobs()
      .values()) {
      await cronJob.fireOnTick();
    }
  };

  /** The Student's Submission as they see it. */
  const getSubmission = async (
    student: TestAgent,
    submissionId: number,
  ): Promise<SubmissionDto> => {
    const { body } = (await student
      .get(`/api/submissions/${submissionId}`)
      .expect(200)) as { body: SubmissionDto };
    return body;
  };

  /** The Submission once it is finished, or as it still is after `JUDGED_TIMEOUT_MS`. */
  const waitForJudged = async (
    student: TestAgent,
    submissionId: number,
  ): Promise<SubmissionDto> => {
    const deadline = Date.now() + JUDGED_TIMEOUT_MS;
    let submission = await getSubmission(student, submissionId);
    while (
      IN_PROGRESS_STATUSES.some((status) => status === submission.status) &&
      Date.now() < deadline
    ) {
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
      submission = await getSubmission(student, submissionId);
    }
    return submission;
  };

  /** A new User's QUEUED Submission, which has no job; returns its id. */
  const createWaitingSubmission = async (
    name: string,
    problemId: number,
  ): Promise<number> => {
    const user = await e2e.app.get(PrismaService).User.create({
      email: `${name}@example.com`,
      name,
      googleId: name,
      avatarUrl: 'https://example.com/avatar.png',
    });
    return createSubmission(e2e, user.id, problemId, {
      createdAt: e2e.clock.now(),
      status: SubmissionStatus.QUEUED,
      rawScore: null,
    });
  };

  /** Makes Postgres refuse the next `times` changes of a Submission to JUDGING. */
  const failJudging = async (times: number): Promise<void> => {
    // A sequence, because the refused change's rollback would undo a count in a table.
    await postgresClient.query(`
      CREATE SEQUENCE judging_failures;
      CREATE FUNCTION fail_judging() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN
        IF nextval('judging_failures') <= ${times} THEN
          RAISE EXCEPTION 'Postgres is failing';
        END IF;
        RETURN NEW;
      END $$;
      CREATE TRIGGER fail_judging BEFORE UPDATE ON "Submission"
        FOR EACH ROW WHEN (NEW."status" = 'JUDGING')
        EXECUTE FUNCTION fail_judging();
    `);
  };

  /** Starts the next run of the one job that waits for it, once there is one; returns the wait this skipped. */
  const startNextRun = async (): Promise<number> => {
    const deadline = Date.now() + JUDGED_TIMEOUT_MS;
    while (Date.now() < deadline) {
      const [job] = await queue.getDelayed();
      if (job) {
        const { delay } = job;
        await job.promote();
        return delay;
      }
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    }
    throw new Error('No job waits for its next run');
  };

  beforeAll(async () => {
    process.env['JUDGE_VMS'] = await fakeCmsWorker.listen();
    e2e = await createE2eApp();
    queue = e2e.app.get(getQueueToken(JUDGE_QUEUE_NAME));
    postgresClient = new PostgresClient({
      connectionString: E2E_DATABASE_URL,
    });
    await postgresClient.connect();
  });

  beforeEach(async () => {
    await e2e.resetState();
  });

  afterEach(async () => {
    fakeCmsWorker.replyDelayMs = 0;
    await waitForIdleQueue(queue);
    await postgresClient.query(`
      DROP FUNCTION IF EXISTS fail_judging CASCADE;
      DROP SEQUENCE IF EXISTS judging_failures;
    `);
  });

  afterAll(async () => {
    await postgresClient.end();
    await e2e.close();
    fakeCmsWorker.close();
  });

  it('judges a Submission in progress that lost its job, once the cron job has run', async () => {
    // Given a Submission left JUDGING, with one Result and no job, so that uploads are refused
    const { student, studentId, problemId } = await setUpProblem(e2e);
    const inputId = await createSubmission(e2e, studentId, problemId, {
      createdAt: e2e.clock.now(),
      status: SubmissionStatus.JUDGING,
      rawScore: null,
      verdicts: [Verdict.WRONG_ANSWER],
    });
    await expectErrorCode(
      student
        .post(`/api/problems/${problemId}/submissions`)
        .attach('file', Buffer.from('int main() {}\n'), 'main.cpp'),
      409,
      'SUBMISSION_IN_PROGRESS',
    );
    // When the cron job runs
    await runCronJobs();
    // Then the Submission is judged from the start
    expect(await waitForJudged(student, inputId)).toMatchObject({
      status: 'DONE',
      score: 100,
    });
    // And the Student can upload again
    await uploadSource(student, problemId);
  });

  it('judges a Submission again, 10 seconds after Postgres failed during its judging', async () => {
    // Given a Postgres that will fail once
    const { student, problemId } = await setUpProblem(e2e);
    await failJudging(1);
    // When the Student uploads a solution
    const inputId = await uploadSource(student, problemId);
    // Then it is judged again, after 10 seconds
    const actualDelayMs = await startNextRun();
    expect(actualDelayMs).toBe(10_000);
    // And it ends with its score
    expect(await waitForJudged(student, inputId)).toMatchObject({
      status: 'DONE',
      score: 100,
    });
  });

  it('makes a Submission a Judge error once Postgres failed on its third run', async () => {
    // Given a Postgres that will fail three times
    const { student, problemId } = await setUpProblem(e2e);
    await failJudging(3);
    // When the Student uploads a solution, and it is judged again twice
    const inputId = await uploadSource(student, problemId);
    await startNextRun();
    await startNextRun();
    // Then it is a Judge error
    expect(await waitForJudged(student, inputId)).toMatchObject({
      status: 'JUDGE_ERROR',
      score: null,
    });
    // And the Student can upload again
    await uploadSource(student, problemId);
  });

  it('makes a Submission a Judge error when it cannot be read on any of its runs', async () => {
    // Given a QUEUED Submission whose test cases Postgres cannot read
    const { student, studentId, problemId } = await setUpProblem(e2e);
    const inputId = await createSubmission(e2e, studentId, problemId, {
      createdAt: e2e.clock.now(),
      status: SubmissionStatus.QUEUED,
      rawScore: null,
    });
    await postgresClient.query('ALTER TABLE "Testcase" RENAME TO "Unreadable"');
    try {
      // When its job runs three times
      await runCronJobs();
      await startNextRun();
      await startNextRun();
      await waitForIdleQueue(queue);
    } finally {
      await postgresClient.query(
        'ALTER TABLE "Unreadable" RENAME TO "Testcase"',
      );
    }
    // Then it is a Judge error
    expect(await getSubmission(student, inputId)).toMatchObject({
      status: 'JUDGE_ERROR',
      score: null,
    });
  });

  it('judges an older Submission that is queued again before the newer ones already waiting', async () => {
    // Given three Students' Submissions, of which only the two newer ones have a job
    const { problemId } = await setUpProblem(e2e);
    const inputOlderId = await createWaitingSubmission('First', problemId);
    const inputNewerIds = [
      await createWaitingSubmission('Second', problemId),
      await createWaitingSubmission('Third', problemId),
    ];
    await queue.pause();
    for (const inputId of inputNewerIds) {
      await e2e.app.get(JudgeService).enqueue(inputId);
    }
    // When the cron job queues the older one behind them, and the judge takes one at a time
    await runCronJobs();
    await queue.resume();
    await waitForIdleQueue(queue);
    // Then the older one was judged first
    const actualSubmissions = await e2e.app
      .get(PrismaService)
      .Submission.where({ status: SubmissionStatus.DONE })
      .select('id')
      .orderBy((submission) => submission.updatedAt.asc())
      .all();
    expect(actualSubmissions.map(({ id }) => id)).toEqual([
      inputOlderId,
      ...inputNewerIds,
    ]);
  });

  it("starts the priorities again from 1 after BullMQ's largest one", async () => {
    // Given a judge that takes nothing off its queue
    await queue.pause();
    // When the Submissions around the largest priority, 2,097,151, are queued
    for (const inputId of [2_097_151, 2_097_152, 2_097_153]) {
      await e2e.app.get(JudgeService).enqueue(inputId);
    }
    // Then the ones after it get 1 and 2
    const actualJobs = await queue.getPrioritized();
    await queue.resume();
    expect(actualJobs.map(({ id, priority }) => ({ id, priority }))).toEqual([
      { id: 'submission-2097152', priority: 1 },
      { id: 'submission-2097153', priority: 2 },
      { id: 'submission-2097151', priority: 2_097_151 },
    ]);
  });

  it('leaves a DONE Submission as it is when its job runs again', async () => {
    // Given a DONE Submission that got 25 points
    const { student, studentId, problemId } = await setUpProblem(e2e);
    const inputId = await createSubmission(e2e, studentId, problemId, {
      createdAt: e2e.clock.now(),
      rawScore: 25,
      verdicts: [Verdict.ACCEPTED, Verdict.WRONG_ANSWER, Verdict.RUNTIME_ERROR],
    });
    const expectedSubmission = await getSubmission(student, inputId);
    // When a job for it runs, on a judge that would accept every test case
    await e2e.app.get(JudgeService).enqueue(inputId);
    await waitForIdleQueue(queue);
    // Then its score and Results have not changed
    expect(expectedSubmission.score).toBe(25);
    expect(await getSubmission(student, inputId)).toEqual(expectedSubmission);
  });

  it('leaves a Submission as it is once it is finished, even while a job is judging it', async () => {
    // Given a Submission that a slow judge is compiling
    const { student, problemId } = await setUpProblem(e2e);
    fakeCmsWorker.replyDelayMs = 300;
    const inputId = await uploadSource(student, problemId);
    let actualSubmission = await getSubmission(student, inputId);
    while (actualSubmission.status === SubmissionStatus.QUEUED) {
      actualSubmission = await getSubmission(student, inputId);
    }
    expect(actualSubmission.status).toBe('COMPILING');
    // When another API instance finishes it with 25 points
    await e2e.app
      .get(PrismaService)
      .Submission.where({ id: inputId })
      .update({ status: SubmissionStatus.DONE, rawScore: 25 });
    const expectedSubmission = await getSubmission(student, inputId);
    await waitForIdleQueue(queue);
    // Then the job changes neither its score nor its Results
    expect(expectedSubmission.score).toBe(25);
    expect(await getSubmission(student, inputId)).toEqual(expectedSubmission);
  });
});
