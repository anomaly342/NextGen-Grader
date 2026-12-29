import type { Queue } from 'bullmq';

const IDLE_TIMEOUT_MS = 3000;
const POLL_INTERVAL_MS = 20;

/** Resolves once every queued job has ended; jobs waiting to run again after a failure do not count. */
export async function waitForIdleQueue(queue: Queue): Promise<void> {
  const deadline = Date.now() + IDLE_TIMEOUT_MS;
  while (await queue.getJobCountByTypes('waiting', 'prioritized', 'active')) {
    if (Date.now() > deadline) throw new Error('The queue is still busy');
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}
