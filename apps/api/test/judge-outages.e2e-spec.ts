import { getQueueToken } from '@nestjs/bullmq';
import { db } from '@repo/prisma';
import type { Queue } from 'bullmq';
import { JUDGE_QUEUE_NAME } from '@/judge/judge.constants';
import { JudgeService } from '@/judge/judge.service';
import { WorkersService } from '@/judge/workers/workers.service';
import { createWaitingSubmission } from './support/create-waiting-submission.util';
import { createE2eApp } from './support/e2e-app.util';
import { FakeCmsWorker } from './support/fake-cms-worker.class';
import { getSubmission } from './support/get-submission.util';
import type { E2eApp } from './support/interfaces';
import { runCronJobs } from './support/run-cron-jobs.util';
import { setUpProblem } from './support/set-up-problem.util';
import { startNextRun } from './support/start-next-run.util';
import { uploadSource } from './support/upload-source.util';
import { waitForJudged } from './support/wait-for-judged.util';

const POLL_INTERVAL_MS = 20;

// The real waits take up to 30 seconds each.
jest.mock('@/judge/workers/workers.constants', () => ({
  ...jest.requireActual<object>('@/judge/workers/workers.constants'),
  PING_INTERVAL_MS: 50,
  REFUSED_WORKER_WAIT_MS: 50,
}));
jest.mock('@/judge/judge.constants', () => ({
  ...jest.requireActual<object>('@/judge/judge.constants'),
  COMPILATION_REPLY_TIMEOUT_MS: 200,
}));

/** The API restarts, or the CMS Workers stop answering, while a Submission is judged. */
describe('Judge outages (e2e)', () => {
  const fakeCmsWorkers = [new FakeCmsWorker(), new FakeCmsWorker()];
  /** Takes the uploads and shows the Submissions. It has no CMS Workers, so it judges nothing. */
  let e2e: E2eApp;
  let queue: Queue;
  let judgeVms: string;
  let mockCloseDatabase: jest.SpiedFunction<typeof db.close>;
  /** The API instances that judge, until they are closed. */
  const judges = new Set<E2eApp>();

  /** Starts an API instance that judges on the fake CMS Workers. */
  const startJudge = async (): Promise<E2eApp> => {
    for (const worker of fakeCmsWorkers) worker.jobGroupCount = 0;
    process.env['JUDGE_VMS'] = judgeVms;
    const judge = await createE2eApp();
    judges.add(judge);
    return judge;
  };

  const closeJudge = async (judge: E2eApp): Promise<void> => {
    judges.delete(judge);
    await judge.close();
  };

  /** How many job groups the CMS Workers have been sent since the last `startJudge`. */
  const countJobGroups = (): number =>
    fakeCmsWorkers.reduce((sum, worker) => sum + worker.jobGroupCount, 0);

  /** Resolves once `countJobGroups` has reached `count`. */
  const waitForJobGroups = async (count: number): Promise<void> => {
    while (countJobGroups() < count) {
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    }
  };

  /** Resolves once `judge` has taken every CMS Worker out of use. */
  const waitForNoHealthyWorker = async (judge: E2eApp): Promise<void> => {
    while (judge.app.get(WorkersService).hasHealthyWorker()) {
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    }
  };

  beforeAll(async () => {
    const entries = await Promise.all(
      fakeCmsWorkers.map((worker) => worker.listen()),
    );
    judgeVms = entries.join(',');
    // Every API instance here shares one database client, which never reopens.
    mockCloseDatabase = jest.spyOn(db, 'close').mockResolvedValue();
    process.env['JUDGE_VMS'] = '';
    e2e = await createE2eApp();
    queue = e2e.app.get(getQueueToken(JUDGE_QUEUE_NAME));
  });

  beforeEach(async () => {
    await e2e.resetState();
    for (const worker of fakeCmsWorkers) {
      worker.jobGroupAnswer = 'RUN';
      await worker.listen();
    }
  });

  afterEach(async () => {
    for (const judge of judges) await closeJudge(judge);
  });

  afterAll(async () => {
    mockCloseDatabase.mockRestore();
    await e2e.close();
    for (const worker of fakeCmsWorkers) worker.close();
  });

  it('judges a Submission on the next API when the API closes during its judging', async () => {
    // Given a Submission that is being compiled
    const { student, problemId } = await setUpProblem(e2e);
    for (const mockWorker of fakeCmsWorkers) mockWorker.jobGroupAnswer = 'NONE';
    const inputJudge = await startJudge();
    const inputId = await uploadSource(student, problemId);
    await waitForJobGroups(1);
    // When the API closes
    await closeJudge(inputJudge);
    // Then the Submission is still in progress
    expect(await getSubmission(student, inputId)).toMatchObject({
      status: 'COMPILING',
      score: null,
    });
    // And it ends with its score once another API has started
    for (const mockWorker of fakeCmsWorkers) mockWorker.jobGroupAnswer = 'RUN';
    await startJudge();
    await startNextRun(queue);
    expect(await waitForJudged(student, inputId)).toMatchObject({
      status: 'DONE',
      score: 100,
    });
  });

  it('judges a Submission on the next API when the API closes during its third run', async () => {
    // Given a Submission whose first two runs ended because the API closed
    const { student, problemId } = await setUpProblem(e2e);
    for (const mockWorker of fakeCmsWorkers) mockWorker.jobGroupAnswer = 'NONE';
    let inputJudge = await startJudge();
    const inputId = await uploadSource(student, problemId);
    for (let i = 0; i < 2; i += 1) {
      await waitForJobGroups(1);
      await closeJudge(inputJudge);
      inputJudge = await startJudge();
      await startNextRun(queue);
    }
    // When the API closes during the third one, the last its job gets
    await waitForJobGroups(1);
    await closeJudge(inputJudge);
    expect(await queue.getJobCounts('delayed', 'prioritized')).toEqual({
      delayed: 0,
      prioritized: 0,
    });
    // Then the Submission is still in progress
    expect(await getSubmission(student, inputId)).toMatchObject({
      status: 'COMPILING',
      score: null,
    });
    // And it ends with its score once another API has started and the cron job has run
    for (const mockWorker of fakeCmsWorkers) mockWorker.jobGroupAnswer = 'RUN';
    const inputNextJudge = await startJudge();
    await runCronJobs(inputNextJudge);
    expect(await waitForJudged(student, inputId)).toMatchObject({
      status: 'DONE',
      score: 100,
    });
  });

  it('leaves a Submission that still waits in the queue when the API closes', async () => {
    // Given two other Submissions that keep both CMS Workers busy, and one that waits behind them
    const { student, problemId } = await setUpProblem(e2e);
    for (const mockWorker of fakeCmsWorkers) mockWorker.jobGroupAnswer = 'NONE';
    const inputJudge = await startJudge();
    for (const inputName of ['First', 'Second']) {
      const inputOtherId = await createWaitingSubmission(
        e2e,
        inputName,
        problemId,
      );
      await e2e.app.get(JudgeService).enqueue(inputOtherId);
    }
    await waitForJobGroups(2);
    const inputId = await uploadSource(student, problemId);
    // When the API closes
    await closeJudge(inputJudge);
    // Then its judging has not started
    expect(await getSubmission(student, inputId)).toMatchObject({
      status: 'QUEUED',
      score: null,
    });
    const actualJobs = await queue.getPrioritized();
    expect(actualJobs.map(({ id }) => id)).toEqual([`submission-${inputId}`]);
  });

  it('closes the API when a Submission is in progress and every CMS Worker is out of use', async () => {
    // Given a Submission waiting for CMS Workers that are all out of use
    const { student, problemId } = await setUpProblem(e2e);
    for (const mockWorker of fakeCmsWorkers) mockWorker.close();
    const inputJudge = await startJudge();
    const inputId = await uploadSource(student, problemId);
    await waitForNoHealthyWorker(inputJudge);
    // When the API closes, it does not hang
    await closeJudge(inputJudge);
    // Then the Submission is still in progress
    expect(await getSubmission(student, inputId)).toMatchObject({
      status: 'COMPILING',
      score: null,
    });
  });

  it('judges a Submission once the CMS Workers are back when all of them go away during its judging', async () => {
    // Given a Submission that is being compiled
    const { student, problemId } = await setUpProblem(e2e);
    for (const mockWorker of fakeCmsWorkers) mockWorker.jobGroupAnswer = 'NONE';
    const inputJudge = await startJudge();
    const inputId = await uploadSource(student, problemId);
    await waitForJobGroups(1);
    // When every CMS Worker goes away, until none is in use
    for (const mockWorker of fakeCmsWorkers) mockWorker.close();
    await waitForNoHealthyWorker(inputJudge);
    // Then the Submission is still in progress
    expect(await getSubmission(student, inputId)).toMatchObject({
      status: 'COMPILING',
      score: null,
    });
    // And it ends with its score once they are back
    for (const mockWorker of fakeCmsWorkers) {
      mockWorker.jobGroupAnswer = 'RUN';
      await mockWorker.listen();
    }
    expect(await waitForJudged(student, inputId)).toMatchObject({
      status: 'DONE',
      score: 100,
    });
  });

  it('sends nothing more over a connection that a reply did not arrive on in time', async () => {
    // Given a Submission that a CMS Worker is compiling
    const { student, problemId } = await setUpProblem(e2e);
    for (const mockWorker of fakeCmsWorkers) mockWorker.jobGroupAnswer = 'NONE';
    const inputJudge = await startJudge();
    await uploadSource(student, problemId);
    await waitForJobGroups(1);
    // When the judge VM loses power, until no CMS Worker is in use
    for (const mockWorker of fakeCmsWorkers) mockWorker.losePower();
    await waitForNoHealthyWorker(inputJudge);
    // Then the later tries failed to connect, so they do not count as sends
    expect(countJobGroups()).toBe(1);
  });

  it('judges a Submission once a CMS Worker that refused it is no longer busy', async () => {
    // Given CMS Workers that are all busy for another API instance
    const { student, problemId } = await setUpProblem(e2e);
    for (const mockWorker of fakeCmsWorkers) {
      mockWorker.jobGroupAnswer = 'REFUSE';
    }
    await startJudge();
    // When they refuse a Submission more often than it has retries, then have time for it
    const inputId = await uploadSource(student, problemId);
    await waitForJobGroups(4);
    for (const mockWorker of fakeCmsWorkers) mockWorker.jobGroupAnswer = 'RUN';
    // Then it ends with its score
    expect(await waitForJudged(student, inputId)).toMatchObject({
      status: 'DONE',
      score: 100,
    });
  });

  it('sends a job group to the other CMS Worker when both have failed it before', async () => {
    // Given two CMS Workers that answer pings but never reply to a job group
    const { student, problemId } = await setUpProblem(e2e);
    for (const mockWorker of fakeCmsWorkers) mockWorker.jobGroupAnswer = 'NONE';
    await startJudge();
    // When a job group is sent 6 times, the last ones after both were out of use and came back
    await uploadSource(student, problemId);
    await waitForJobGroups(6);
    // Then it went to each in turn
    expect(fakeCmsWorkers.map(({ jobGroupCount }) => jobGroupCount)).toEqual([
      3, 3,
    ]);
  });

  it('makes a Submission a Judge error once the same job group was sent 10 times without a reply', async () => {
    // Given a Submission waiting for CMS Workers that cannot be reached
    const { student, problemId } = await setUpProblem(e2e);
    for (const mockWorker of fakeCmsWorkers) mockWorker.close();
    const inputJudge = await startJudge();
    const inputId = await uploadSource(student, problemId);
    await waitForNoHealthyWorker(inputJudge);
    // When they are back, but one never replies and the other drops its connection
    fakeCmsWorkers[0].jobGroupAnswer = 'NONE';
    fakeCmsWorkers[1].jobGroupAnswer = 'DROP';
    for (const mockWorker of fakeCmsWorkers) await mockWorker.listen();
    // Then it is a Judge error, after 10 sends: the failed connections did not count
    expect(await waitForJudged(student, inputId)).toMatchObject({
      status: 'JUDGE_ERROR',
      score: null,
    });
    expect(countJobGroups()).toBe(10);
  });

  it('makes a Submission a Judge error after 3 retries when the CMS Workers answer with something unreadable', async () => {
    // Given CMS Workers that answer every job group with something that is not a reply
    const { student, problemId } = await setUpProblem(e2e);
    for (const mockWorker of fakeCmsWorkers) {
      mockWorker.jobGroupAnswer = 'GARBLE';
    }
    await startJudge();
    // When the Student uploads a solution
    const inputId = await uploadSource(student, problemId);
    // Then it is a Judge error after 4 sends, like any other failure
    expect(await waitForJudged(student, inputId)).toMatchObject({
      status: 'JUDGE_ERROR',
      score: null,
    });
    expect(countJobGroups()).toBe(4);
  });
});
