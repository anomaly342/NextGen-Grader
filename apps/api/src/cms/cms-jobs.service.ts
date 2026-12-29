import { Injectable } from '@nestjs/common';
import { Verdict, type Language, type ModelRow } from '@repo/prisma';
import {
  BYTES_PER_KB,
  BYTES_PER_MB,
  MS_PER_SECOND,
  CMS_BATCH_PARAMETERS,
  CMS_EXIT_STATUS,
  CMS_OUTCOME_MATCHED,
  CMS_LANGUAGE_NAMES,
  CMS_SOURCE_CODENAME,
  COMPILER_MESSAGE_MAX_LENGTH,
  MEMORY_LIMIT_CRASH_SHARE,
} from './cms.constants';
import type { JudgedTestcase } from '@/judge/interfaces';
import type {
  CmsCompilationJob,
  CmsCompiledJob,
  CmsEvaluatedJob,
  CmsEvaluationJob,
  CmsJobFields,
} from './interfaces';

/**
 * Translates between our rows and the job dicts a CMS v1.5.1 Worker takes and
 * returns (`cms/grading/Job.py`): Batch task type, one source as `Main.%l`.
 */
@Injectable()
export class CmsJobsService {
  /** The compilation job for one Submission's source. */
  buildCompilationJob(
    language: Language,
    sourceDigest: ModelRow<'Submission'>['sourceDigest'],
  ): CmsCompilationJob {
    return {
      ...this.buildBatchFields(language),
      type: 'compilation',
      files: { [CMS_SOURCE_CODENAME]: sourceDigest },
      executables: {},
    };
  }

  /**
   * The evaluation job for one test case, run with the compiled
   * `executables`. A test case's own limits win over the Problem's.
   */
  buildEvaluationJob(
    language: Language,
    executables: CmsJobFields['executables'],
    testcase: JudgedTestcase,
    problem: Pick<ModelRow<'Problem'>, 'timeLimitMs' | 'memoryLimitMb'>,
  ): CmsEvaluationJob {
    return {
      ...this.buildBatchFields(language),
      type: 'evaluation',
      files: {},
      executables,
      input: testcase.inputDigest,
      output: testcase.outputDigest,
      time_limit: (testcase.timeLimitMs ?? problem.timeLimitMs) / MS_PER_SECOND,
      memory_limit:
        (testcase.memoryLimitMb ?? problem.memoryLimitMb) * BYTES_PER_MB,
      // A Hidden one's too: it is shown if the test case is made a Sample.
      get_output: true,
      only_execution: false,
    };
  }

  /**
   * What the compiler printed, for the Student to read, cut short: the first
   * errors are the ones that matter, and a template error can run to
   * hundreds of KB.
   */
  readCompilerMessage(job: CmsCompiledJob): string {
    return [job.plus?.stdout, job.plus?.stderr]
      .filter(Boolean)
      .join('\n')
      .slice(0, COMPILER_MESSAGE_MAX_LENGTH);
  }

  /** The Result of a test case the Worker ran (`success` true). */
  readResult(
    job: CmsEvaluatedJob,
  ): Pick<
    ModelRow<'Result'>,
    'verdict' | 'timeMs' | 'memoryKb' | 'outputDigest'
  > {
    return {
      verdict: this.readVerdict(job),
      timeMs: Math.round((job.plus?.execution_time ?? 0) * MS_PER_SECOND),
      memoryKb: Math.round((job.plus?.execution_memory ?? 0) / BYTES_PER_KB),
      outputDigest: job.user_output ?? null,
    };
  }

  /**
   * The verdict of a test case the Worker ran. CMS has no out-of-memory
   * status, so a crash near the memory limit counts as one.
   */
  private readVerdict(job: CmsEvaluatedJob): Verdict {
    const exitStatus = job.plus?.exit_status;
    if (
      exitStatus === CMS_EXIT_STATUS.TIMEOUT ||
      exitStatus === CMS_EXIT_STATUS.WALL_TIMEOUT
    ) {
      return Verdict.TIME_LIMIT;
    }
    if (
      exitStatus === CMS_EXIT_STATUS.SIGNAL ||
      exitStatus === CMS_EXIT_STATUS.NONZERO_RETURN
    ) {
      const isNearMemoryLimit =
        (job.plus?.execution_memory ?? 0) >=
        job.memory_limit * MEMORY_LIMIT_CRASH_SHARE;
      return isNearMemoryLimit ? Verdict.MEMORY_LIMIT : Verdict.RUNTIME_ERROR;
    }
    return Number(job.outcome) === CMS_OUTCOME_MATCHED
      ? Verdict.ACCEPTED
      : Verdict.WRONG_ANSWER;
  }

  /** The fields every Batch job shares, for one language and no grader. */
  private buildBatchFields(
    language: Language,
  ): Omit<CmsJobFields, 'files' | 'executables'> {
    return {
      operation: null,
      task_type: 'Batch',
      task_type_parameters: CMS_BATCH_PARAMETERS,
      language: CMS_LANGUAGE_NAMES[language],
      multithreaded_sandbox: false,
      managers: {},
    };
  }
}
