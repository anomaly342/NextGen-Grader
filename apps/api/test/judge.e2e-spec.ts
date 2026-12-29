import {
  Language,
  SubmissionStatus,
  TestcaseVisibility,
  Verdict,
  type ModelRow,
} from '@repo/prisma';
import { JudgeService } from '@/judge/judge.service';
import { FsObjectsService } from '@/prisma/fs-objects.service';
import { PrismaService } from '@/prisma/prisma.service';
import { createE2eApp } from './support/e2e-app.util';
import { MINIMAL_CLASSROOM } from './support/e2e-data.constants';
import type { E2eApp } from './support/interfaces';

/**
 * Judging on a real judge VM (spec #53, Seam 2). Runs only where JUDGE_VMS
 * lists Workers whose cms.conf names the e2e database (`docs/ops/judge-vm.md`);
 * never in CI.
 */
const JUDGE_VMS = process.env['JUDGE_VMS'];
const SKIP_REASON =
  'Judge e2e skipped: set JUDGE_VMS to Workers whose cms.conf names the e2e database (docs/ops/judge-vm.md, section 6)';
if (!JUDGE_VMS) console.warn(SKIP_REASON);
const describeWithJudge = JUDGE_VMS ? describe : describe.skip;

/** Long enough for a cold Java compile and a time-limit run, with retries. */
const JUDGED_TIMEOUT_MS = 120_000;
const POLL_INTERVAL_MS = 200;

const STATUSES_IN_PROGRESS: readonly SubmissionStatus[] = [
  SubmissionStatus.QUEUED,
  SubmissionStatus.COMPILING,
  SubmissionStatus.JUDGING,
];

const CPP_A_PLUS_B = `#include <cstdio>
int main() { long long a, b; std::scanf("%lld %lld", &a, &b); std::printf("%lld\\n", a + b); }
`;
const CPP_ALWAYS_THREE = `#include <cstdio>
int main() { std::printf("3\\n"); }
`;
const CPP_ENDLESS = `int main() { volatile unsigned long long i = 0; while (1) { i++; } }
`;
const CPP_HUGE_ARRAY = `#include <cstdio>
#include <cstring>
static char huge[512 * 1024 * 1024];
int main() { std::memset(huge, 1, sizeof huge); std::printf("%d\\n", huge[12345]); }
`;
const CPP_CRASH = `#include <cstdlib>
int main() { std::abort(); }
`;
const CPP_SYNTAX_ERROR = `int main() { return 0 }
`;
const JAVA_A_PLUS_B = `import java.util.Scanner;
public class Main {
  public static void main(String[] args) {
    Scanner in = new Scanner(System.in);
    long a = in.nextLong(), b = in.nextLong();
    System.out.println(a + b);
  }
}
`;

/** Sample `1 2` → `3` (weight 1) and Hidden `10 20` → `30` (weight 3). */
const A_PLUS_B_TESTCASES = [
  {
    input: '1 2\n',
    output: '3\n',
    visibility: TestcaseVisibility.SAMPLE,
    weight: 1,
  },
  {
    input: '10 20\n',
    output: '30\n',
    visibility: TestcaseVisibility.HIDDEN,
    weight: 3,
  },
] as const;

/** SHA-1 of `3\n` and `30\n`, what a correct source prints on the Sample and on the Hidden one, from `sha1sum`. */
const SAMPLE_OUTPUT_DIGEST = 'a3db5c13ff90a36963278c6a39e4ee3c22e2a436';
const HIDDEN_OUTPUT_DIGEST = '97ea7ec8a6bb8ab9049d86bc39b5be2b0800b14b';

describeWithJudge('Judge (e2e)', () => {
  let e2e: E2eApp;
  let prismaService: PrismaService;
  let fsObjectsService: FsObjectsService;
  let userCount = 0;

  beforeAll(async () => {
    // One Worker only, so a second API instance has to share it (the busy refusal test).
    const [host, firstPort] = JUDGE_VMS!.split(',')[0].split(':');
    process.env['JUDGE_VMS'] = `${host}:${firstPort}:1`;
    e2e = await createE2eApp();
    prismaService = e2e.app.get(PrismaService);
    fsObjectsService = e2e.app.get(FsObjectsService);
  });

  beforeEach(async () => {
    await e2e.resetState();
  });

  afterAll(async () => {
    await e2e.close();
    process.env['JUDGE_VMS'] = JUDGE_VMS;
  });

  /** A new Student's QUEUED Submission of `source` to an A + B Problem. */
  async function createSubmission(
    language: Language,
    source: string,
  ): Promise<ModelRow<'Submission'>['id']> {
    userCount += 1;
    const user = await prismaService.User.create({
      email: `judged${userCount}@example.com`,
      name: `Judged ${userCount}`,
      googleId: `judged-${userCount}`,
      avatarUrl: 'https://example.com/avatar.png',
    });
    const classroom = await prismaService.Classroom.create({
      ...MINIMAL_CLASSROOM,
      language,
      ownerId: user.id,
    });
    const problem = await prismaService.Problem.create({
      classroomId: classroom.id,
      title: 'A + B',
      statement: 'Print a + b.',
      memoryLimitMb: 64,
    });
    for (const [i, testcase] of A_PLUS_B_TESTCASES.entries()) {
      const inputDigest = await fsObjectsService.store(
        new TextEncoder().encode(testcase.input),
        'e2e input',
      );
      const outputDigest = await fsObjectsService.store(
        new TextEncoder().encode(testcase.output),
        'e2e output',
      );
      await prismaService.Testcase.create({
        problemId: problem.id,
        position: i + 1,
        visibility: testcase.visibility,
        weight: testcase.weight,
        inputDigest,
        outputDigest,
      });
    }
    const sourceDigest = await fsObjectsService.store(
      new TextEncoder().encode(source),
      'e2e source',
    );
    const submission = await prismaService.Submission.create({
      userId: user.id,
      problemId: problem.id,
      sourceDigest,
    });
    return submission.id;
  }

  /** The Submission once judging has finished, with its Results in test case order. */
  async function waitForJudged(
    submissionId: ModelRow<'Submission'>['id'],
  ): Promise<
    Pick<
      ModelRow<'Submission'>,
      'status' | 'rawScore' | 'testsVersion' | 'compilerMessage'
    > & { results: Pick<ModelRow<'Result'>, 'verdict' | 'outputDigest'>[] }
  > {
    const deadline = Date.now() + JUDGED_TIMEOUT_MS;
    while (Date.now() < deadline) {
      const submission = await prismaService.Submission.where({
        id: submissionId,
      })
        .select('status', 'rawScore', 'testsVersion', 'compilerMessage')
        .include('results', (results) =>
          results
            .select('verdict', 'outputDigest')
            .orderBy((result) => result.testcaseId.asc()),
        )
        .first();
      if (submission && !STATUSES_IN_PROGRESS.includes(submission.status)) {
        return submission;
      }
      await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
    }
    throw new Error(`Submission ${submissionId} was not judged in time`);
  }

  /** Queues a new Submission of `source` and waits for its judging. */
  async function judge(
    language: Language,
    source: string,
  ): ReturnType<typeof waitForJudged> {
    const submissionId = await createSubmission(language, source);
    await e2e.app.get(JudgeService).enqueue(submissionId);
    return waitForJudged(submissionId);
  }

  it(
    'accepts a correct C++ source, keeping its output on every test case',
    async () => {
      // Given a correct A + B in C++

      // When it is judged
      const actualSubmission = await judge(Language.CPP17, CPP_A_PLUS_B);

      // Then both test cases pass, the score is full and both outputs are kept
      expect(actualSubmission).toMatchObject({
        status: SubmissionStatus.DONE,
        rawScore: 100,
        testsVersion: 1,
        compilerMessage: null,
      });
      expect(actualSubmission.results).toEqual([
        { verdict: Verdict.ACCEPTED, outputDigest: SAMPLE_OUTPUT_DIGEST },
        { verdict: Verdict.ACCEPTED, outputDigest: HIDDEN_OUTPUT_DIGEST },
      ]);
    },
    JUDGED_TIMEOUT_MS,
  );

  it(
    "scores only the passed test cases' share of the weight",
    async () => {
      // Given a source that prints 3 whatever the input

      // When it is judged
      const actualSubmission = await judge(Language.CPP17, CPP_ALWAYS_THREE);

      // Then the Sample (weight 1 of 4) passes and the Hidden one is a wrong answer
      expect(actualSubmission.status).toBe(SubmissionStatus.DONE);
      expect(actualSubmission.rawScore).toBe(25);
      expect(actualSubmission.results.map(({ verdict }) => verdict)).toEqual([
        Verdict.ACCEPTED,
        Verdict.WRONG_ANSWER,
      ]);
    },
    JUDGED_TIMEOUT_MS,
  );

  it.each([
    ['an endless loop', CPP_ENDLESS, Verdict.TIME_LIMIT],
    ['a huge array', CPP_HUGE_ARRAY, Verdict.MEMORY_LIMIT],
    ['a crash', CPP_CRASH, Verdict.RUNTIME_ERROR],
  ])(
    'gives every test case of %s its verdict',
    async (_, inputSource, expectedVerdict) => {
      // Given a source that cannot finish normally

      // When it is judged
      const actualSubmission = await judge(Language.CPP17, inputSource);

      // Then each test case gets the verdict and the score is 0
      expect(actualSubmission.status).toBe(SubmissionStatus.DONE);
      expect(actualSubmission.rawScore).toBe(0);
      expect(actualSubmission.results.map(({ verdict }) => verdict)).toEqual([
        expectedVerdict,
        expectedVerdict,
      ]);
    },
    JUDGED_TIMEOUT_MS,
  );

  it(
    "ends a source that does not compile as a Compile error with the compiler's message",
    async () => {
      // Given a C++ source missing a semicolon

      // When it is judged
      const actualSubmission = await judge(Language.CPP17, CPP_SYNTAX_ERROR);

      // Then it is a Compile error with g++'s message, no score and no Results
      expect(actualSubmission).toMatchObject({
        status: SubmissionStatus.COMPILE_ERROR,
        rawScore: null,
        results: [],
      });
      expect(actualSubmission.compilerMessage).toContain('error');
    },
    JUDGED_TIMEOUT_MS,
  );

  it(
    'accepts a correct Java source',
    async () => {
      // Given a correct A + B in Java, class Main

      // When it is judged
      const actualSubmission = await judge(Language.JAVA, JAVA_A_PLUS_B);

      // Then it is accepted
      expect(actualSubmission).toMatchObject({
        status: SubmissionStatus.DONE,
        rawScore: 100,
      });
    },
    JUDGED_TIMEOUT_MS,
  );

  it(
    'judges two Submissions on one Worker shared by two API instances',
    async () => {
      // Given a second API instance sharing this one's only Worker
      const inputSecondInstance = await createE2eApp();
      try {
        // When two Submissions are queued at once, so one instance's job is refused while the other judges
        const inputSubmissionIds = [
          await createSubmission(Language.CPP17, CPP_A_PLUS_B),
          await createSubmission(Language.CPP17, CPP_A_PLUS_B),
        ];
        await Promise.all(
          inputSubmissionIds.map((id) => e2e.app.get(JudgeService).enqueue(id)),
        );
        const actualSubmissions = await Promise.all(
          inputSubmissionIds.map((id) => waitForJudged(id)),
        );

        // Then the refusal is not a failure: both are accepted
        expect(actualSubmissions.map(({ status }) => status)).toEqual([
          SubmissionStatus.DONE,
          SubmissionStatus.DONE,
        ]);
        expect(actualSubmissions.map(({ rawScore }) => rawScore)).toEqual([
          100, 100,
        ]);
      } finally {
        await inputSecondInstance.close();
      }
    },
    JUDGED_TIMEOUT_MS,
  );
});
