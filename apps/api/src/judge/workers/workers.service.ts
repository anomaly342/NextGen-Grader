import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { CMS_BUSY_REFUSAL } from '@/cms/cms.constants';
import { CmsNoAnswerError } from '@/cms/classes/cms-no-answer-error.class';
import { CmsRpcService } from '@/cms/cms-rpc.service';
import type { CmsJob, CmsReturnedJob } from '@/cms/interfaces';
import { JudgeConfigService } from '@/judge/config/config.service';
import {
  MAX_JUDGE_RETRIES,
  MAX_UNANSWERED_SENDS,
  PING_INTERVAL_MS,
  PING_TIMEOUT_MS,
  REFUSED_WORKER_WAIT_MS,
  UNHEALTHY_AFTER_FAILURES,
} from './workers.constants';
import { WorkersClosedError } from './classes/workers-closed-error.class';
import { WorkersError } from './classes/workers-error.class';
import type {
  SubmissionJudging,
  WaitingJobGroup,
  WorkerState,
} from './interfaces';

/**
 * Hands job groups to free CMS Workers (ADR 0007), earlier Submissions'
 * groups first. Tracks in memory which Workers this instance is waiting on. A
 * busy refusal (another API instance holds the Worker) moves the group to the
 * next Worker; a failure or a missing answer sends it back to the front of the
 * queue, for a different Worker if one is free. Once a Submission is a Judge
 * error, none of its groups is sent or resolved again.
 */
@Injectable()
export class WorkersService implements OnModuleDestroy {
  private readonly logger = new Logger(WorkersService.name);
  private readonly workerStates: readonly WorkerState[];
  private readonly waiting: WaitingJobGroup[] = [];
  /** Groups sent to a Worker that has not answered yet. */
  private readonly running = new Set<WaitingJobGroup>();
  private isClosed = false;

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
   * Every group of the Submission rejects with a `WorkersError` once the
   * failures the Workers answered with (a sandbox error, an RPC error) pass
   * `MAX_JUDGE_RETRIES`, or one group was sent `MAX_UNANSWERED_SENDS` times
   * without a reply within `timeoutMs`. A Worker that cannot be reached counts
   * towards neither.
   */
  executeJobGroup<TJob extends CmsReturnedJob>(
    jobs: readonly CmsJob[],
    timeoutMs: number,
    judging: SubmissionJudging,
  ): Promise<TJob[]> {
    return new Promise((resolve, reject) => {
      if (this.isClosed) {
        reject(new WorkersClosedError());
        return;
      }
      const laterIndex = this.waiting.findIndex(
        (waiting) => waiting.judging.submissionId > judging.submissionId,
      );
      const index = laterIndex === -1 ? this.waiting.length : laterIndex;
      this.waiting.splice(index, 0, {
        jobs,
        timeoutMs,
        failedOn: new Set(),
        unansweredSends: 0,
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

  /**
   * Stops judging when Nest shuts down, without waiting for the Workers: every
   * job group, running, waiting or still to come, rejects with a
   * `WorkersClosedError`.
   */
  onModuleDestroy(): void {
    this.isClosed = true;
    for (const { pingTimer } of this.workerStates) {
      if (pingTimer) clearInterval(pingTimer);
    }
    for (const group of [...this.running, ...this.waiting.splice(0)]) {
      group.reject(new WorkersClosedError());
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
    this.running.add(group);
    let jobs: readonly CmsReturnedJob[];
    try {
      jobs = await this.cmsRpcService
        .executeJobGroup(state.worker, group.jobs, group.timeoutMs)
        .finally(() => this.running.delete(group));
    } catch (err) {
      // Already rejected; a retry would open a new connection.
      if (this.isClosed) return;
      if ((err as Error).message.includes(CMS_BUSY_REFUSAL)) {
        this.requeueRefused(group, state);
      } else {
        this.retry(group, state, err as Error);
      }
      return;
    }
    if (this.isClosed) return;
    if (jobs.length !== group.jobs.length) {
      this.retry(group, state, new Error('the reply did not return every job'));
      return;
    }
    if (!jobs.every(({ success }) => success)) {
      this.retry(
        group,
        state,
        new Error('the sandbox failed or a file was missing'),
      );
      return;
    }
    state.consecutiveFailures = 0;
    state.isBusy = false;
    if (group.judging.error) group.reject(group.judging.error);
    else group.resolve([...jobs]);
    this.dispatch();
  }

  /**
   * Puts `group` back in front, unless its Submission is a Judge error, and
   * leaves the refusing Worker alone a moment.
   */
  private requeueRefused(group: WaitingJobGroup, state: WorkerState): void {
    if (group.judging.error) group.reject(group.judging.error);
    else this.waiting.unshift(group);
    setTimeout(() => {
      state.isBusy = false;
      this.dispatch();
    }, REFUSED_WORKER_WAIT_MS).unref();
    this.dispatch();
  }

  /**
   * Counts a failure against the Worker, and against the Submission's retries
   * or, when the Worker did not answer, the group's sends. Then retries the
   * group from the front of the queue. Once either count is used up, rejects
   * the group and drops the Submission's waiting groups.
   */
  private retry(
    group: WaitingJobGroup,
    state: WorkerState,
    reason: Error,
  ): void {
    this.countWorkerFailure(state, reason.message);
    const { judging } = group;
    if (!(reason instanceof CmsNoAnswerError)) judging.failures += 1;
    else if (reason.wasSent) group.unansweredSends += 1;
    if (judging.failures > MAX_JUDGE_RETRIES) {
      judging.error ??= new WorkersError(
        `Judge error after ${MAX_JUDGE_RETRIES} retries: ${reason.message}`,
      );
    } else if (group.unansweredSends >= MAX_UNANSWERED_SENDS) {
      judging.error ??= new WorkersError(
        `Judge error after ${MAX_UNANSWERED_SENDS} sends without a reply: ${reason.message}`,
      );
    }
    if (judging.error) {
      group.reject(judging.error);
      for (let i = this.waiting.length - 1; i >= 0; i--) {
        if (this.waiting[i].judging === judging) {
          this.waiting.splice(i, 1)[0].reject(judging.error);
        }
      }
    } else {
      group.failedOn.add(state);
      // It failed on every Worker: start over, avoiding only this one.
      if (group.failedOn.size === this.workerStates.length) {
        group.failedOn.clear();
        group.failedOn.add(state);
      }
      this.waiting.unshift(group);
    }
    this.dispatch();
  }

  /** Frees the Worker, or takes it out of use after too many failures in a row. */
  private countWorkerFailure(state: WorkerState, reason: string): void {
    const { host, port } = state.worker;
    this.logger.warn(`Worker ${host}:${port} failed a job group: ${reason}`);
    state.isBusy = false;
    state.consecutiveFailures += 1;
    if (state.consecutiveFailures >= UNHEALTHY_AFTER_FAILURES) {
      this.startPinging(state);
    }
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
