import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { CMS_BUSY_REFUSAL } from '@/cms/cms.constants';
import { CmsRpcService } from '@/cms/cms-rpc.service';
import type { CmsJob, CmsReturnedJob } from '@/cms/interfaces';
import { JudgeConfigService } from '@/judge/config/config.service';
import {
  MAX_JUDGE_RETRIES,
  PING_INTERVAL_MS,
  PING_TIMEOUT_MS,
  REFUSED_WORKER_WAIT_MS,
  UNHEALTHY_AFTER_FAILURES,
} from './workers.constants';
import { WorkersError } from './workers-error.class';
import type {
  SubmissionJudging,
  WaitingJobGroup,
  WorkerState,
} from './interfaces';

/**
 * Hands job groups to free CMS Workers (ADR 0007), earlier Submissions'
 * groups first. Tracks in memory which Workers this instance is waiting on. A
 * busy refusal (another API instance holds the Worker) moves the group to the
 * next Worker; a failure sends it back to the front of the queue, for a
 * different Worker if one is free. Once a Submission is out of retries, none
 * of its groups is sent or resolved again.
 */
@Injectable()
export class WorkersService implements OnModuleDestroy {
  private readonly logger = new Logger(WorkersService.name);
  private readonly workerStates: readonly WorkerState[];
  private readonly waiting: WaitingJobGroup[] = [];

  constructor(
    private readonly cmsRpcService: CmsRpcService,
    judgeConfigService: JudgeConfigService,
  ) {
    this.workerStates = judgeConfigService.workers.map((worker) => ({
      worker,
      isBusy: false,
      consecutiveFailures: 0,
      pingTimer: null,
    }));
  }

  /**
   * Runs `jobs` as one job group on a Worker and resolves with the jobs as the
   * Worker returns them. It waits behind the groups of lower Submission ids.
   * A failure (a sandbox error, an RPC error, or no reply within `timeoutMs`)
   * counts against `judging`; every group of the Submission rejects with a
   * `WorkersError` once its failures pass `MAX_JUDGE_RETRIES`.
   */
  executeJobGroup<TJob extends CmsReturnedJob>(
    jobs: readonly CmsJob[],
    timeoutMs: number,
    judging: SubmissionJudging,
  ): Promise<TJob[]> {
    return new Promise((resolve, reject) => {
      const laterIndex = this.waiting.findIndex(
        (waiting) => waiting.judging.submissionId > judging.submissionId,
      );
      const index = laterIndex === -1 ? this.waiting.length : laterIndex;
      this.waiting.splice(index, 0, {
        jobs,
        timeoutMs,
        failedOn: new Set(),
        judging,
        resolve: resolve as (jobs: unknown[]) => void,
        reject,
      });
      this.dispatch();
    });
  }

  /** Whether any Worker is in use; false as well when none is configured. */
  hasHealthyWorker(): boolean {
    return this.workerStates.some(({ pingTimer }) => pingTimer === null);
  }

  /** Stops pinging unhealthy Workers when Nest shuts down. */
  onModuleDestroy(): void {
    for (const { pingTimer } of this.workerStates) {
      if (pingTimer) clearInterval(pingTimer);
    }
  }

  /** Sends waiting groups, from the front, while a Worker is free. */
  private dispatch(): void {
    while (this.waiting.length) {
      const state = this.pickWorker(this.waiting[0]);
      if (!state) return;
      void this.send(this.waiting.shift()!, state);
    }
  }

  /** A free, healthy Worker, preferring one `group` has not failed on. */
  private pickWorker(group: WaitingJobGroup): WorkerState | undefined {
    const free = this.workerStates.filter(
      ({ isBusy, pingTimer }) => !isBusy && pingTimer === null,
    );
    return free.find((state) => !group.failedOn.has(state)) ?? free[0];
  }

  /** Runs `group` on `state`'s Worker and settles it, retries it or re-queues it. */
  private async send(
    group: WaitingJobGroup,
    state: WorkerState,
  ): Promise<void> {
    state.isBusy = true;
    let jobs: readonly CmsReturnedJob[];
    try {
      jobs = await this.cmsRpcService.executeJobGroup(
        state.worker,
        group.jobs,
        group.timeoutMs,
      );
    } catch (err) {
      if ((err as Error).message.includes(CMS_BUSY_REFUSAL)) {
        this.requeueRefused(group, state);
      } else {
        this.retry(group, state, (err as Error).message);
      }
      return;
    }
    if (jobs.length !== group.jobs.length) {
      this.retry(group, state, 'the reply did not return every job');
      return;
    }
    if (!jobs.every(({ success }) => success)) {
      this.retry(group, state, 'the sandbox failed or a file was missing');
      return;
    }
    state.consecutiveFailures = 0;
    state.isBusy = false;
    if (this.isOutOfRetries(group.judging)) {
      group.reject(new WorkersError('Judge error: another job group failed'));
    } else {
      group.resolve([...jobs]);
    }
    this.dispatch();
  }

  /**
   * Puts `group` back in front, unless its Submission is out of retries, and
   * leaves the refusing Worker alone a moment.
   */
  private requeueRefused(group: WaitingJobGroup, state: WorkerState): void {
    if (this.isOutOfRetries(group.judging)) {
      group.reject(new WorkersError('Judge error: another job group failed'));
    } else {
      this.waiting.unshift(group);
    }
    setTimeout(() => {
      state.isBusy = false;
      this.dispatch();
    }, REFUSED_WORKER_WAIT_MS).unref();
    this.dispatch();
  }

  /**
   * Counts a failure against the Worker and the group's Submission, then
   * retries the group from the front of the queue. Once the Submission has
   * used its last retry, rejects the group and drops the Submission's waiting
   * groups.
   */
  private retry(
    group: WaitingJobGroup,
    state: WorkerState,
    reason: string,
  ): void {
    const { host, port } = state.worker;
    this.logger.warn(`Worker ${host}:${port} failed a job group: ${reason}`);
    state.isBusy = false;
    state.consecutiveFailures += 1;
    if (state.consecutiveFailures >= UNHEALTHY_AFTER_FAILURES) {
      this.startPinging(state);
    }
    group.judging.failures += 1;
    if (this.isOutOfRetries(group.judging)) {
      const err = new WorkersError(
        `Judge error after ${MAX_JUDGE_RETRIES} retries: ${reason}`,
      );
      group.reject(err);
      for (let i = this.waiting.length - 1; i >= 0; i--) {
        if (this.waiting[i].judging === group.judging) {
          this.waiting.splice(i, 1)[0].reject(err);
        }
      }
    } else {
      group.failedOn.add(state);
      this.waiting.unshift(group);
    }
    this.dispatch();
  }

  /** Whether `judging`'s Submission has used up its retries. */
  private isOutOfRetries(judging: SubmissionJudging): boolean {
    return judging.failures > MAX_JUDGE_RETRIES;
  }

  /** Takes an unhealthy Worker out of use and pings it until it answers. */
  private startPinging(state: WorkerState): void {
    if (state.pingTimer) return;
    const { host, port } = state.worker;
    this.logger.warn(`Worker ${host}:${port} is unhealthy; pinging it`);
    state.pingTimer = setInterval(() => {
      this.cmsRpcService.echo(state.worker, PING_TIMEOUT_MS).then(
        () => {
          if (!state.pingTimer) return;
          clearInterval(state.pingTimer);
          state.pingTimer = null;
          state.consecutiveFailures = 0;
          this.logger.log(`Worker ${host}:${port} answered; back in use`);
          this.dispatch();
        },
        // Still down: the next ping tries again.
        () => undefined,
      );
    }, PING_INTERVAL_MS);
    state.pingTimer.unref();
  }
}
