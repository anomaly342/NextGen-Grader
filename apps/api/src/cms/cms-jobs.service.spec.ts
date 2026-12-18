import { Language, TestcaseVisibility, Verdict } from '@repo/prisma';
import { CmsJobsService } from './cms-jobs.service';
import type {
  CmsCompiledJob,
  CmsEvaluatedJob,
  CmsExecutionStats,
  CmsExitStatus,
} from './interfaces';

describe('CmsJobsService', () => {
  const service = new CmsJobsService();
  const inputSourceDigest = 'a'.repeat(40);

  it('builds a Batch compilation job for the source under the Main.%l codename', () => {
    const actualJob = service.buildCompilationJob(
      Language.CPP17,
      inputSourceDigest,
    );

    expect(actualJob).toEqual({
      type: 'compilation',
      operation: null,
      task_type: 'Batch',
      task_type_parameters: ['alone', ['', ''], 'diff'],
      language: 'C++17 / g++',
      multithreaded_sandbox: false,
      files: { 'Main.%l': inputSourceDigest },
      managers: {},
      executables: {},
    });
  });

  it("builds a Hidden test case's evaluation job with the Problem's limits in seconds and bytes, without its output", () => {
    const inputExecutables = { Main: 'b'.repeat(40) };
    const inputTestcase = {
      inputDigest: 'c'.repeat(40),
      outputDigest: 'd'.repeat(40),
      visibility: TestcaseVisibility.HIDDEN,
      timeLimitMs: null,
      memoryLimitMb: null,
    };
    const inputProblem = { timeLimitMs: 2000, memoryLimitMb: 64 };

    const actualJob = service.buildEvaluationJob(
      Language.CPP17,
      inputExecutables,
      inputTestcase,
      inputProblem,
    );

    expect(actualJob).toEqual({
      type: 'evaluation',
      operation: null,
      task_type: 'Batch',
      task_type_parameters: ['alone', ['', ''], 'diff'],
      language: 'C++17 / g++',
      multithreaded_sandbox: false,
      files: {},
      managers: {},
      executables: inputExecutables,
      input: 'c'.repeat(40),
      output: 'd'.repeat(40),
      time_limit: 2,
      memory_limit: 67108864,
      get_output: false,
      only_execution: false,
    });
  });

  it("builds a Sample test case's evaluation job with its own limits, asking for its output", () => {
    const inputTestcase = {
      inputDigest: 'c'.repeat(40),
      outputDigest: 'd'.repeat(40),
      visibility: TestcaseVisibility.SAMPLE,
      timeLimitMs: 500,
      memoryLimitMb: 128,
    };
    const inputProblem = { timeLimitMs: 2000, memoryLimitMb: 64 };

    const actualJob = service.buildEvaluationJob(
      Language.CPP17,
      { Main: 'b'.repeat(40) },
      inputTestcase,
      inputProblem,
    );

    expect(actualJob).toMatchObject({
      time_limit: 0.5,
      memory_limit: 134217728,
      get_output: true,
    });
  });

  describe('readCompilerMessage', () => {
    /** A returned compilation job whose compiler printed `stdout` and `stderr`. */
    function buildCompiledJob(stdout: string, stderr: string): CmsCompiledJob {
      return {
        ...service.buildCompilationJob(Language.CPP17, inputSourceDigest),
        success: true,
        compilation_success: false,
        plus: {
          execution_time: 0.2,
          execution_wall_clock_time: 0.3,
          execution_memory: 1024 * 1024,
          exit_status: 'nonzero return',
          stdout,
          stderr,
        },
      };
    }

    it("joins the compiler's stdout and stderr", () => {
      const inputJob = buildCompiledJob(
        'Main.cpp: In function main:',
        "Main.cpp:3:1: error: expected ';'",
      );

      expect(service.readCompilerMessage(inputJob)).toBe(
        "Main.cpp: In function main:\nMain.cpp:3:1: error: expected ';'",
      );
    });

    it('keeps only the first 16 KB of a long message', () => {
      const inputJob = buildCompiledJob('', 'e'.repeat(20000));

      expect(service.readCompilerMessage(inputJob)).toBe('e'.repeat(16384));
    });
  });

  describe('readResult', () => {
    /** A returned evaluation job whose run ended with `stats`. */
    function buildEvaluatedJob(
      outcome: string,
      stats: Partial<CmsExecutionStats>,
    ): CmsEvaluatedJob {
      const sentJob = service.buildEvaluationJob(
        Language.CPP17,
        { Main: 'b'.repeat(40) },
        {
          inputDigest: 'c'.repeat(40),
          outputDigest: 'd'.repeat(40),
          visibility: TestcaseVisibility.HIDDEN,
          timeLimitMs: null,
          memoryLimitMb: null,
        },
        { timeLimitMs: 1000, memoryLimitMb: 64 },
      );
      return {
        ...sentJob,
        success: true,
        outcome,
        plus: {
          execution_time: 0.01,
          execution_wall_clock_time: 0.02,
          execution_memory: 1024 * 1024,
          exit_status: 'ok',
          ...stats,
        },
      };
    }

    it.each<CmsExitStatus>(['timeout', 'wall timeout'])(
      'gives TIME_LIMIT for a %s',
      (inputExitStatus) => {
        const inputJob = buildEvaluatedJob('0.0', {
          exit_status: inputExitStatus,
        });

        expect(service.readResult(inputJob).verdict).toBe(Verdict.TIME_LIMIT);
      },
    );

    it.each<[string, Partial<CmsExecutionStats>]>([
      ['a signal', { exit_status: 'signal', signal: 11 }],
      ['a nonzero return', { exit_status: 'nonzero return' }],
    ])('gives RUNTIME_ERROR for %s under the memory limit', (_, inputStats) => {
      const inputJob = buildEvaluatedJob('0.0', inputStats);

      expect(service.readResult(inputJob).verdict).toBe(Verdict.RUNTIME_ERROR);
    });

    it.each<[string, Partial<CmsExecutionStats>]>([
      ['an out-of-memory kill', { exit_status: 'signal', signal: 9 }],
      ['a bad_alloc abort', { exit_status: 'signal', signal: 6 }],
      ['a MemoryError exit', { exit_status: 'nonzero return' }],
    ])(
      'gives MEMORY_LIMIT for %s at 90% of the memory limit',
      (_, inputStats) => {
        const inputJob = buildEvaluatedJob('0.0', {
          ...inputStats,
          execution_memory: 0.9 * 64 * 1024 * 1024,
        });

        expect(service.readResult(inputJob).verdict).toBe(Verdict.MEMORY_LIMIT);
      },
    );

    it('gives RUNTIME_ERROR for a crash just under 90% of the memory limit', () => {
      const inputJob = buildEvaluatedJob('0.0', {
        exit_status: 'signal',
        signal: 11,
        execution_memory: 0.9 * 64 * 1024 * 1024 - 1,
      });

      expect(service.readResult(inputJob).verdict).toBe(Verdict.RUNTIME_ERROR);
    });

    it('gives ACCEPTED for a clean run whose output matched', () => {
      const inputJob = buildEvaluatedJob('1.0', { exit_status: 'ok' });

      expect(service.readResult(inputJob).verdict).toBe(Verdict.ACCEPTED);
    });

    it('gives WRONG_ANSWER for a clean run whose output did not match', () => {
      const inputJob = buildEvaluatedJob('0.0', { exit_status: 'ok' });

      expect(service.readResult(inputJob).verdict).toBe(Verdict.WRONG_ANSWER);
    });

    it('gives the CPU time in ms, the peak memory in KiB and the output digest', () => {
      const inputJob = {
        ...buildEvaluatedJob('1.0', {
          execution_time: 0.0126,
          execution_memory: 3 * 1024 * 1024 + 512,
        }),
        user_output: 'e'.repeat(40),
      };

      expect(service.readResult(inputJob)).toEqual({
        verdict: Verdict.ACCEPTED,
        timeMs: 13,
        memoryKb: 3073,
        outputDigest: 'e'.repeat(40),
      });
    });
  });

  it.each([
    [Language.C11, 'C11 / gcc'],
    [Language.JAVA, 'Java / JDK'],
    [Language.PYTHON3, 'Python 3 / CPython'],
  ])('names %s as CMS does: %s', (inputLanguage, expectedName) => {
    const actualJob = service.buildCompilationJob(
      inputLanguage,
      inputSourceDigest,
    );

    expect(actualJob.language).toBe(expectedName);
  });
});
