import { randomUUID } from 'node:crypto';
import { TcpConnection } from '@/common/classes/tcp-connection.class';
import { CMS_RPC_MAX_MESSAGE_BYTES, CMS_RPC_TERMINATOR } from './cms.constants';
import type { JudgeWorker } from '@/judge/workers/interfaces';
import type { CmsRpcReply, PendingCmsCall } from './interfaces';

/**
 * One connection to a Worker speaking CMS's RPC (`cms/io/rpc.py`): JSON
 * messages ending `\r\n`, at most 1 MiB, replies matched to requests by
 * `__id`. Carries any number of calls at once.
 */
export class CmsRpcConnection extends TcpConnection {
  /** Calls awaiting their reply, by `__id`. */
  private readonly pendingCalls = new Map<string, PendingCmsCall>();

  /** Opens the connection to `worker`; `onClosed` runs once it has closed. */
  constructor(
    worker: JudgeWorker,
    private readonly onClosed: () => void,
  ) {
    super({
      host: worker.host,
      port: worker.port,
      delimiter: CMS_RPC_TERMINATOR,
      maxMessageBytes: CMS_RPC_MAX_MESSAGE_BYTES,
    });
  }

  /**
   * Calls `method` and resolves with its `__data`. Rejects with the Worker's
   * `__error`, a connection error, or after `timeoutMs` without a reply.
   */
  call(
    method: string,
    data: Record<string, unknown>,
    timeoutMs: number,
  ): Promise<unknown> {
    const id = randomUUID().replaceAll('-', '');
    return new Promise((resolve, reject) => {
      // Throws, and so rejects, before the call is registered.
      this.send(JSON.stringify({ __id: id, __method: method, __data: data }));
      const timer = setTimeout(() => {
        this.pendingCalls.delete(id);
        reject(new Error(`CMS RPC: no reply to ${method} in ${timeoutMs} ms`));
      }, timeoutMs);
      this.pendingCalls.set(id, { resolve, reject, timer });
    });
  }

  /** Settles the call `message` answers; closes on a malformed one. */
  protected onMessage(message: string): void {
    const reply = this.parseReply(message);
    if (reply) this.settle(reply);
    else this.close(new Error('malformed reply'));
  }

  /** Rejects every call still waiting. */
  protected onClose(err: Error): void {
    this.onClosed();
    for (const call of this.pendingCalls.values()) {
      clearTimeout(call.timer);
      call.reject(new Error(`CMS RPC: ${err.message}`));
    }
    this.pendingCalls.clear();
  }

  /** The reply in `message`, or null if it is not one. */
  private parseReply(message: string): CmsRpcReply | null {
    try {
      const reply = JSON.parse(message) as Partial<CmsRpcReply>;
      return typeof reply.__id === 'string' ? (reply as CmsRpcReply) : null;
    } catch {
      return null;
    }
  }

  /** Resolves or rejects the call `reply` answers; ignores a late reply. */
  private settle(reply: CmsRpcReply): void {
    const call = this.pendingCalls.get(reply.__id);
    if (!call) return;
    this.pendingCalls.delete(reply.__id);
    clearTimeout(call.timer);
    if (reply.__error === null) {
      call.resolve(reply.__data);
    } else {
      call.reject(new Error(`CMS RPC: ${reply.__error}`));
    }
  }
}
