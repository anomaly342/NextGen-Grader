import type { Queue } from 'bullmq';

const DELAYED_TIMEOUT_MS = 3000;
const POLL_INTERVAL_MS = 20;

/** Starts the next run of the one job that waits for it, once there is one; returns the wait this skipped. */
export async function startNextRun(queue: Queue): Promise<number> {
  const deadline = Date.now() + DELAYED_TIMEOUT_MS;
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
}
