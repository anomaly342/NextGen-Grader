import { once } from 'node:events';
import {
  createServer,
  type AddressInfo,
  type Server,
  type Socket,
} from 'node:net';
import { CMS_BUSY_REFUSAL, CMS_RPC_TERMINATOR } from '@/cms/cms.constants';
import type {
  CmsJob,
  CmsJobGroup,
  CmsReturnedJob,
  CmsRpcReply,
} from '@/cms/interfaces';

/**
 * Stands in for a CMS Worker: speaks its RPC over TCP, but compiles every
 * source and accepts every test case, in 12 ms and 3277 KB, without running
 * anything, unless `isBroken`. What it says a program printed is the expected
 * output, which is already stored.
 */
export class FakeCmsWorker {
  private readonly server: Server = createServer((socket) => {
    this.sockets.add(socket);
    socket.on('close', () => this.sockets.delete(socket));
    // The API may close the connection before a reply is written.
    socket.on('error', () => undefined);
    this.answerCalls(socket);
  });
  private readonly sockets = new Set<Socket>();
  /** 0 until the first `listen`, which picks a free one. */
  private port = 0;

  /** Whether the sandbox fails every job from now on. */
  isBroken = false;

  /**
   * What becomes of each job group from now on: the Worker runs it, refuses it
   * because it is busy, answers with something that is not a reply, drops its
   * connection, or never replies. A ping is always answered.
   */
  jobGroupAnswer: 'RUN' | 'REFUSE' | 'GARBLE' | 'DROP' | 'NONE' = 'RUN';

  /** How many job groups have arrived. */
  jobGroupCount = 0;

  /** `replyDelayMs` keeps each status on screen for that long. */
  constructor(public replyDelayMs = 0) {}

  /**
   * Starts listening if it is not, after `close` on the same port as before;
   * resolves with the `JUDGE_VMS` value that names it.
   */
  async listen(): Promise<string> {
    if (!this.server.listening) {
      this.server.listen(this.port, '127.0.0.1');
      await once(this.server, 'listening');
      this.port = (this.server.address() as AddressInfo).port;
    }
    return `127.0.0.1:${this.port}:1`;
  }

  /** Drops every connection and stops listening. */
  close(): void {
    for (const socket of this.sockets) socket.destroy();
    this.server.close();
  }

  /**
   * Stops listening and never replies again, but leaves its connections open,
   * as when the judge VM loses power.
   */
  losePower(): void {
    this.jobGroupAnswer = 'NONE';
    this.server.close();
  }

  /** Answers each `echo` and `execute_job_group` that arrives on `socket`. */
  private answerCalls(socket: Socket): void {
    let received = '';
    socket.on('data', (chunk) => {
      const messages = (received + chunk.toString()).split(CMS_RPC_TERMINATOR);
      received = messages.pop()!;
      for (const message of messages) {
        const { __id, __method, __data } = JSON.parse(message) as {
          __id: string;
          __method: string;
          __data: { string: string; job_group_dict: CmsJobGroup<CmsJob> };
        };
        if (__method === 'echo') {
          this.reply(socket, { __id, __data: __data.string, __error: null });
        } else {
          this.answerJobGroup(socket, __id, __data.job_group_dict.jobs);
        }
      }
    });
  }

  /** Does with the job group what `jobGroupAnswer` says. */
  private answerJobGroup(
    socket: Socket,
    __id: string,
    jobs: readonly CmsJob[],
  ): void {
    this.jobGroupCount += 1;
    switch (this.jobGroupAnswer) {
      case 'RUN':
        this.reply(socket, {
          __id,
          __data: { jobs: jobs.map((job) => this.run(job)) },
          __error: null,
        });
        break;
      case 'REFUSE':
        this.reply(socket, {
          __id,
          __data: null,
          __error: `Request ${CMS_BUSY_REFUSAL}`,
        });
        break;
      case 'GARBLE':
        socket.write(`not a reply${CMS_RPC_TERMINATOR}`);
        break;
      case 'DROP':
        socket.destroy();
        break;
      case 'NONE':
        break;
    }
  }

  /** Sends `reply` after `replyDelayMs`. */
  private reply(socket: Socket, reply: CmsRpcReply): void {
    setTimeout(() => {
      socket.write(JSON.stringify(reply) + CMS_RPC_TERMINATOR);
    }, this.replyDelayMs);
  }

  /** `job` as a Worker returns it: after a run that went well, unless `isBroken`. */
  private run(job: CmsJob): CmsReturnedJob {
    const success = !this.isBroken;
    const plus = {
      execution_time: 0.012,
      execution_wall_clock_time: 0.012,
      execution_memory: 3277 * 1024,
      exit_status: 'ok',
    } as const;
    if (job.type === 'compilation') {
      return { ...job, success, compilation_success: true, plus };
    }
    return {
      ...job,
      success,
      outcome: '1.0',
      plus,
      user_output: job.get_output ? job.output : null,
    };
  }
}
