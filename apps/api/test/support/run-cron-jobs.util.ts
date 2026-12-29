import { SchedulerRegistry } from '@nestjs/schedule';
import type { E2eApp } from './interfaces';

/** Runs the app's cron jobs now, instead of at the next minute. */
export async function runCronJobs(e2e: E2eApp): Promise<void> {
  for (const cronJob of e2e.app.get(SchedulerRegistry).getCronJobs().values()) {
    await cronJob.fireOnTick();
  }
}
