import { randomUUID } from 'node:crypto';
import { TcpConnection } from '@/common/classes/tcp-connection.class';
import {
  CMS_RPC_MAX_MESSAGE_BYTES,
  CMS_RPC_TERMINATOR,
} from '@/cms/cms.constants';
import type { CmsRpcReply, PendingCmsCall } from '@/cms/interfaces';
import type { JudgeWorker } from '@/judge/workers/interfaces';
import { CmsNoAnswerError } from './cms-no-answer-error.class';

/**
 * One connection to a Worker speaking CMS's RPC (`cms/io/rpc.py`): JSON
 * messages ending `\r\n`, at most 1 MiB, replies matched to requests by
 * `__id`. Carries any number of calls at once.
 */
export class CmsRpcConnection extends TcpConnection {
  /** Calls awaiting their reply, by `__id`. */
  private readonly pendingCalls = new Map<string, PendingCmsCall>();
  /** Why this side closed the connection, for the calls still waiting. */
  private failure: Error | null = null;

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
   * `__error`, or with a `CmsNoAnswerError` when the connection fails or
   * `timeoutMs` passes without a reply. That timeout also closes the
   * connection: it may be dead, and then nothing sent over it arrives.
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
        this.failure = new CmsNoAnswerError(
          `CMS RPC: no reply to ${method} in ${timeoutMs} ms`,
          this.hasConnected,
        );
        this.close();
      }, timeoutMs);
      this.pendingCalls.set(id, { resolve, reject, timer });
    });
  }

  /**
   * Closes the connection. `err` means that the Worker's reply could not be
   * read: an answer, though a failed one, so not a `CmsNoAnswerError`.
   */
  override close(err?: Error): void {
    if (err) this.failure = new Error(`CMS RPC: ${err.message}`);
    super.close(err);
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
    const failure =
      this.failure ??
      new CmsNoAnswerError(`CMS RPC: ${err.message}`, this.hasConnected);
    for (const call of this.pendingCalls.values()) {
      clearTimeout(call.timer);
      call.reject(failure);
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
