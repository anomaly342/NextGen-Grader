import { once } from 'node:events';
import {
  createServer,
  type AddressInfo,
  type Server,
  type Socket,
} from 'node:net';
import { CMS_RPC_TERMINATOR } from '@/cms/cms.constants';
import type {
  CmsJob,
  CmsJobGroup,
  CmsReturnedJob,
  CmsRpcReply,
} from '@/cms/interfaces';

/**
 * Stands in for a CMS Worker: speaks its RPC over TCP, but compiles every
 * source and accepts every test case, in 12 ms and 3277 KB, without running
 * anything, unless `isBroken`. A Sample's output is the expected one, which is
 * already stored.
 */
export class FakeCmsWorker {
  private readonly server: Server = createServer((socket) => {
    this.sockets.add(socket);
    this.answerCalls(socket);
  });
  private readonly sockets = new Set<Socket>();

  /** Whether the sandbox fails every job from now on. */
  isBroken = false;

  /** `replyDelayMs` keeps each status on screen for that long. */
  constructor(public replyDelayMs = 0) {}

  /** Starts listening; resolves with the `JUDGE_VMS` value that names it. */
  async listen(): Promise<string> {
    this.server.listen(0, '127.0.0.1');
    await once(this.server, 'listening');
    const { port } = this.server.address() as AddressInfo;
    return `127.0.0.1:${port}:1`;
  }

  /** Drops every connection and stops listening. */
  close(): void {
    for (const socket of this.sockets) socket.destroy();
    this.server.close();
  }

  /** Answers each `execute_job_group` that arrives on `socket`. */
  private answerCalls(socket: Socket): void {
    let received = '';
    socket.on('data', (chunk) => {
      const messages = (received + chunk.toString()).split(CMS_RPC_TERMINATOR);
      received = messages.pop()!;
      for (const message of messages) {
        const call = JSON.parse(message) as {
          __id: string;
          __data: { job_group_dict: CmsJobGroup<CmsJob> };
        };
        const reply: CmsRpcReply = {
          __id: call.__id,
          __data: {
            jobs: call.__data.job_group_dict.jobs.map((job) => this.run(job)),
          },
          __error: null,
        };
        setTimeout(() => {
          socket.write(JSON.stringify(reply) + CMS_RPC_TERMINATOR);
        }, this.replyDelayMs);
      }
    });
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
