import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { CMS_ECHO_TEXT } from './cms.constants';
import { CmsRpcConnection } from './classes/cms-rpc-connection.class';
import type { JudgeWorker } from '@/judge/workers/interfaces';
import type { CmsJob, CmsJobGroup, CmsReturnedJob } from './interfaces';

/**
 * Calls methods on CMS Workers over CMS's RPC. Keeps one connection per
 * Worker, opened on first use and dropped when it closes.
 */
@Injectable()
export class CmsRpcService implements OnModuleDestroy {
  /** One connection per Worker, by `host:port`. */
  private readonly connections = new Map<string, CmsRpcConnection>();

  /**
   * Runs `jobs` as one job group on `worker` and resolves with the jobs it
   * returns, none when the reply holds no job group. Rejects like `call`.
   */
  async executeJobGroup(
    worker: JudgeWorker,
    jobs: readonly CmsJob[],
    timeoutMs: number,
  ): Promise<readonly CmsReturnedJob[]> {
    const reply = (await this.call(
      worker,
      'execute_job_group',
      { job_group_dict: { jobs } },
      timeoutMs,
    )) as Partial<CmsJobGroup<CmsReturnedJob>> | null;
    return reply?.jobs ?? [];
  }

  /** Resolves once `worker` answers an `echo`. Rejects like `call`. */
  async echo(worker: JudgeWorker, timeoutMs: number): Promise<void> {
    await this.call(worker, 'echo', { string: CMS_ECHO_TEXT }, timeoutMs);
  }

  /** Closes every Worker connection when Nest shuts down. */
  onModuleDestroy(): void {
    for (const connection of this.connections.values()) connection.close();
  }

  /**
   * Calls `method` on `worker` and resolves with its `__data`. Rejects with the
   * Worker's `__error`, or with a `CmsNoAnswerError` when the connection fails
   * or `timeoutMs` passes without a reply.
   */
  private call(
    worker: JudgeWorker,
    method: string,
    data: Record<string, unknown>,
    timeoutMs: number,
  ): Promise<unknown> {
    const key = `${worker.host}:${worker.port}`;
    let connection = this.connections.get(key);
    if (!connection) {
      connection = new CmsRpcConnection(worker, () => {
        this.connections.delete(key);
      });
      this.connections.set(key, connection);
    }
    return connection.call(method, data, timeoutMs);
  }
}
