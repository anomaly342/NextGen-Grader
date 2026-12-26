import { Injectable } from '@nestjs/common';
import {
  DEFAULT_JUDGE_BATCH_SIZE,
  JUDGE_VMS_ENTRY_PATTERN,
  MAX_TCP_PORT,
} from './config.constants';
import type { JudgeWorker } from '@/judge/workers/interfaces';

/** The judging settings, read from the environment once at startup. */
@Injectable()
export class JudgeConfigService {
  /**
   * Every CMS Worker the API may send jobs to, from `JUDGE_VMS`
   * (`host:firstPort:count[,…]`, one entry per judge VM).
   */
  readonly workers: readonly JudgeWorker[];

  /** Test cases per evaluation job group, from `JUDGE_BATCH_SIZE`. */
  readonly batchSize: number;

  /** Throws on an invalid setting, so a typo stops the API at startup. */
  constructor() {
    this.workers = this.parseJudgeVms(process.env['JUDGE_VMS']);
    this.batchSize = this.parseBatchSize(process.env['JUDGE_BATCH_SIZE']);
  }

  /** A whole number of 1 or more; unset or empty means the default. */
  private parseBatchSize(batchSize: string | undefined): number {
    if (!batchSize) return DEFAULT_JUDGE_BATCH_SIZE;
    const parsed = Number(batchSize);
    if (!Number.isInteger(parsed) || parsed < 1) {
      throw new Error(
        `JUDGE_BATCH_SIZE: "${batchSize}" is not a whole number of 1 or more`,
      );
    }
    return parsed;
  }

  /**
   * One Worker per port of each `host:firstPort:count` entry. Unset or empty
   * means no Workers: Submissions wait in the queue (CI, or development
   * without a VM).
   */
  private parseJudgeVms(judgeVms: string | undefined): JudgeWorker[] {
    if (!judgeVms) return [];
    return judgeVms.split(',').flatMap((entry) => {
      const match = JUDGE_VMS_ENTRY_PATTERN.exec(entry.trim());
      const firstPort = Number(match?.[2]);
      const count = Number(match?.[3]);
      const lastPort = firstPort + count - 1;
      if (!match || firstPort < 1 || count < 1 || lastPort > MAX_TCP_PORT) {
        throw new Error(
          `JUDGE_VMS: "${entry}" is not host:firstPort:count with ports 1–${MAX_TCP_PORT} and a count of 1 or more`,
        );
      }
      return Array.from({ length: count }, (_, i) => ({
        host: match[1],
        port: firstPort + i,
      }));
    });
  }
}
