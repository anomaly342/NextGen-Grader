import { getQueueToken } from '@nestjs/bullmq';
import type { Queue } from 'bullmq';
import { JUDGE_QUEUE_NAME } from '@/judge/judge.constants';
import { createE2eApp } from './support/e2e-app.util';
import { FakeCmsWorker } from './support/fake-cms-worker.class';
import type { E2eApp } from './support/interfaces';
import { setUpProblem } from './support/set-up-problem.util';
import { uploadSource } from './support/upload-source.util';
import { waitForIdleQueue } from './support/wait-for-idle-queue.util';

/** Apart from judge-queue.e2e-spec.ts, because failing Workers stay out of use for 30 seconds. */
describe('Judge errors (e2e)', () => {
  // Two, because one is out of use after two failures and a Judge error takes four.
  const fakeCmsWorkers = [new FakeCmsWorker(), new FakeCmsWorker()];
  let e2e: E2eApp;
  let queue: Queue;

  beforeAll(async () => {
    const judgeVms = await Promise.all(
      fakeCmsWorkers.map((worker) => worker.listen()),
    );
    process.env['JUDGE_VMS'] = judgeVms.join(',');
    e2e = await createE2eApp();
    queue = e2e.app.get(getQueueToken(JUDGE_QUEUE_NAME));
    await e2e.resetState();
  });

  afterAll(async () => {
    await e2e.close();
    for (const worker of fakeCmsWorkers) worker.close();
  });

  it('makes a Submission a Judge error at once when the CMS Workers fail it', async () => {
    // Given CMS Workers whose sandbox fails every job
    const { student, problemId } = await setUpProblem(e2e);
    for (const mockWorker of fakeCmsWorkers) mockWorker.isBroken = true;
    // When the Student uploads a solution and its first run ends
    const inputId = await uploadSource(student, problemId);
    await waitForIdleQueue(queue);
    // Then it is a Judge error, and no other run waits
    const { body: actualSubmission } = (await student
      .get(`/api/submissions/${inputId}`)
      .expect(200)) as { body: unknown };
    expect(actualSubmission).toMatchObject({
      status: 'JUDGE_ERROR',
      score: null,
    });
    expect(await queue.getDelayed()).toEqual([]);
  });
});
