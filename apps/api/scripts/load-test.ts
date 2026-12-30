// Measures how long Students wait for the judge: puts many Submissions in the judge queue at once and times each one.
// How to run it and read its output: docs/ops/judge-vm.md, section 7.
//
// Usage, in apps/api: bun run load-test [--count <N>] [--problem <id>]
//
// Needs the data of packages/prisma/src/seeds/problems.ts and a running API with JUDGE_VMS set: that API judges, this
// script only queues and watches. Each Submission belongs to a different Student of the seeded large Classroom, since a
// Student may have only one in progress. The script deletes its Submissions when it ends.
import { parseArgs } from 'node:util';
import { PRIORITY_LIMIT, Queue } from 'bullmq';
import { IN_PROGRESS_STATUSES } from '@repo/lib/submission/submission-progress';
import {
  db,
  Language,
  SubmissionStatus,
  Verdict,
  type ModelRow,
} from '@repo/prisma';
import { MS_PER_SECOND } from '@/cms/cms.constants';
import {
  JUDGE_JOB_NAME,
  JUDGE_JOB_OPTIONS,
  JUDGE_QUEUE_NAME,
} from '@/judge/judge.constants';
import type { JudgeJobData } from '@/judge/interfaces';
import { FsObjectsService } from '@/prisma/fs-objects.service';
import { PrismaModule } from '@/prisma/prisma.module';
import { PrismaService } from '@/prisma/prisma.service';

/** What the source of a Submission does: the verdict it gets on every test case. */
type SourceKind = (typeof SOURCE_KINDS)[number];

/** One Submission of the run; times are milliseconds since the whole batch was queued. */
interface TimedSubmission {
  readonly id: ModelRow<'Submission'>['id'];
  readonly kind: SourceKind;
  status: SubmissionStatus;
  verdicts: readonly Verdict[];
  firstResultMs: number | null;
  doneMs: number | null;
}

const DEFAULT_COUNT = 30;
const POLL_INTERVAL_MS = 200;
/** How often the queue length is printed. */
const QUEUE_PRINT_INTERVAL_MS = 1000;
/** Gives up when no Submission changed for this long: more than a compilation with all its retries. */
const STALLED_AFTER_MS = 180_000;
/** Gives up when no API has taken a Submission off the queue by then: an idle one takes it at once. */
const NOT_TAKEN_AFTER_MS = 10_000;

const SEED_EMAIL_DOMAIN = 'judge-seed.kmutnb.ac.th';
const DEFAULT_PROBLEM = { classroom: 'Judge Seed: C++', title: 'A + B' };
/** The seeded Problems that SOURCES solve. */
const A_PLUS_B_TITLE = /^(A \+ B|Large Problem \d+)$/;

const SOURCE_KINDS = [
  Verdict.ACCEPTED,
  Verdict.WRONG_ANSWER,
  Verdict.TIME_LIMIT,
] as const;

/** A + B per language: correct, subtracting instead, and never ending. */
const SOURCES: Readonly<
  Record<Language, Readonly<Record<SourceKind, string>>>
> = {
  C11: {
    ACCEPTED: `#include <stdio.h>
int main(void) { long long a, b; scanf("%lld %lld", &a, &b); printf("%lld\\n", a + b); return 0; }
`,
    WRONG_ANSWER: `#include <stdio.h>
int main(void) { long long a, b; scanf("%lld %lld", &a, &b); printf("%lld\\n", a - b); return 0; }
`,
    TIME_LIMIT: `int main(void) { volatile unsigned long long i = 0; while (1) { i++; } }
`,
  },
  CPP17: {
    ACCEPTED: `#include <iostream>
int main() { long long a, b; std::cin >> a >> b; std::cout << a + b << '\\n'; }
`,
    WRONG_ANSWER: `#include <iostream>
int main() { long long a, b; std::cin >> a >> b; std::cout << a - b << '\\n'; }
`,
    TIME_LIMIT: `int main() { volatile unsigned long long i = 0; while (1) { i++; } }
`,
  },
  JAVA: {
    ACCEPTED: `import java.util.Scanner;
public class Main {
  public static void main(String[] args) {
    Scanner in = new Scanner(System.in);
    System.out.println(in.nextLong() + in.nextLong());
  }
}
`,
    WRONG_ANSWER: `import java.util.Scanner;
public class Main {
  public static void main(String[] args) {
    Scanner in = new Scanner(System.in);
    System.out.println(in.nextLong() - in.nextLong());
  }
}
`,
    TIME_LIMIT: `public class Main {
  static volatile long i = 0;
  public static void main(String[] args) { while (true) { i++; } }
}
`,
  },
  PYTHON3: {
    ACCEPTED: `a, b = map(int, input().split())
print(a + b)
`,
    WRONG_ANSWER: `a, b = map(int, input().split())
print(a - b)
`,
    TIME_LIMIT: `while True:
    pass
`,
  },
};

const prismaService = new PrismaService();
const queue = new Queue<JudgeJobData>(JUDGE_QUEUE_NAME, {
  connection: { url: process.env['REDIS_URL'] },
});

main()
  .catch((err: Error) => {
    console.error(err.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await queue.close();
    // Closes the database pool, as when the API shuts down.
    await new PrismaModule().onModuleDestroy();
  });

/** Runs the load test, then deletes the Submissions it made. */
async function main(): Promise<void> {
  const { count, problemId } = readFlags();
  if (!(await queue.getWorkersCount())) {
    throw new Error(
      'No API is judging: start apps/api with JUDGE_VMS set, on the same REDIS_URL.',
    );
  }
  const problem = await findProblem(problemId);
  console.log(
    `${count} Submissions to "${problem.title}" (Problem ${problem.id}, ${problem.language}, ` +
      `${problem.testcaseCount} test cases)\n`,
  );
  // Set before anything is written, so Ctrl+C always reaches the clean-up below.
  const interruption = new AbortController();
  process.once('SIGINT', () => {
    interruption.abort();
  });
  const submissions = await createSubmissions(
    problem.id,
    problem.language,
    count,
  );
  try {
    await queueSubmissions(submissions);
    await watchSubmissions(submissions, interruption.signal);
    printReport(submissions);
  } finally {
    const ids = submissions.map(({ id }) => id);
    // A job still queued finds its Submission gone and does nothing; one being judged only logs an error in the API.
    await prismaService.Submission.where((submission) =>
      submission.id.in(ids),
    ).deleteAll();
  }
}

/** `--count` and `--problem`; throws on anything that is not a whole number of 1 or more. */
function readFlags(): {
  count: number;
  problemId: ModelRow<'Problem'>['id'] | null;
} {
  const { values } = parseArgs({
    options: {
      count: { type: 'string', default: String(DEFAULT_COUNT) },
      problem: { type: 'string' },
    },
  });
  for (const [flag, value] of Object.entries(values)) {
    if (!/^[1-9]\d*$/.test(value)) {
      throw new Error(`--${flag}: "${value}" is not a whole number above 0`);
    }
  }
  return {
    count: Number(values.count),
    problemId: values.problem ? Number(values.problem) : null,
  };
}

/** The seeded Problem to submit to; refuses one that is not seeded, or that SOURCES do not solve. */
async function findProblem(
  problemId: ModelRow<'Problem'>['id'] | null,
): Promise<
  Pick<ModelRow<'Problem'>, 'id' | 'title'> & {
    language: Language;
    testcaseCount: number;
  }
> {
  const seeded = await prismaService.Problem.where((problem) =>
    problem.classroom.some((classroom) =>
      classroom.owner.some((owner) =>
        owner.email.eq(`teacher@${SEED_EMAIL_DOMAIN}`),
      ),
    ),
  )
    .select('id', 'title')
    .include('classroom', (classroom) => classroom.select('name', 'language'))
    .include('testcases', (testcases) => testcases.count())
    .orderBy((problem) => problem.id.asc())
    .all();
  const problem = seeded.find(({ id, title, classroom }) =>
    problemId === null
      ? classroom?.name === DEFAULT_PROBLEM.classroom &&
        title === DEFAULT_PROBLEM.title
      : id === problemId && A_PLUS_B_TITLE.test(title),
  );
  if (problem) {
    return {
      id: problem.id,
      title: problem.title,
      language: problem.classroom!.language,
      testcaseCount: problem.testcases,
    };
  }
  const choices = seeded
    .filter(({ title }) => A_PLUS_B_TITLE.test(title))
    .map(({ id, title, classroom }) => `  ${id}  ${classroom?.name}: ${title}`);
  throw new Error(
    choices.length
      ? `--problem must be a seeded A + B Problem:\n${choices.join('\n')}`
      : 'No seeded Problems: run "bun src/seeds/problems.ts" in packages/prisma.',
  );
}

/** `count` QUEUED Submissions, each by another seeded Student, taking turns through SOURCE_KINDS. */
async function createSubmissions(
  problemId: ModelRow<'Problem'>['id'],
  language: Language,
  count: number,
): Promise<TimedSubmission[]> {
  const inProgress = await prismaService.Submission.where((submission) =>
    submission.status.in([...IN_PROGRESS_STATUSES]),
  )
    .select('userId')
    .all();
  const busyUserIds = new Set(inProgress.map(({ userId }) => userId));
  const seededStudents = await prismaService.User.where((user) =>
    user.email.like(`large%@${SEED_EMAIL_DOMAIN}`),
  )
    .select('id')
    .all();
  const students = seededStudents
    .filter(({ id }) => !busyUserIds.has(id))
    .slice(0, count);
  if (students.length < count) {
    throw new Error(
      `--count: only ${students.length} seeded Students are free to submit`,
    );
  }
  const fsObjectsService = new FsObjectsService();
  const digests = new Map<SourceKind, ModelRow<'FsObject'>['digest']>();
  for (const kind of SOURCE_KINDS) {
    const bytes = new TextEncoder().encode(SOURCES[language][kind]);
    const digest = await fsObjectsService.store(bytes, `load test ${kind}`);
    digests.set(kind, digest);
  }
  return db.transaction(async (tx) => {
    const submissions: TimedSubmission[] = [];
    for (const [i, { id: userId }] of students.entries()) {
      const kind = SOURCE_KINDS[i % SOURCE_KINDS.length];
      const { id } = await tx.orm.public.Submission.select('id').create({
        userId,
        problemId,
        sourceDigest: digests.get(kind)!,
      });
      submissions.push({
        id,
        kind,
        status: SubmissionStatus.QUEUED,
        verdicts: [],
        firstResultMs: null,
        doneMs: null,
      });
    }
    return submissions;
  });
}

/** Queues every Submission at once, with the job `JudgeService.enqueue` makes. */
async function queueSubmissions(
  submissions: readonly TimedSubmission[],
): Promise<void> {
  await queue.addBulk(
    submissions.map(({ id }) => ({
      name: JUDGE_JOB_NAME,
      data: { submissionId: id },
      opts: {
        ...JUDGE_JOB_OPTIONS,
        jobId: `submission-${id}`,
        priority: ((id - 1) % PRIORITY_LIMIT) + 1,
      },
    })),
  );
}

/**
 * Notes the times until every Submission is judged, nothing moves any more, or `signal` aborts. Prints the queue
 * length on the way.
 */
async function watchSubmissions(
  submissions: TimedSubmission[],
  signal: AbortSignal,
): Promise<void> {
  const startedAt = performance.now();
  console.log('   time  waiting  being judged  finished');
  let lastChangeMs = 0;
  let nextPrintMs = 0;
  while (!signal.aborted) {
    const hasChanged = await updateTimes(submissions, startedAt);
    const elapsedMs = performance.now() - startedAt;
    if (hasChanged) lastChangeMs = elapsedMs;
    const finished = submissions.filter(({ doneMs }) => doneMs !== null).length;
    const isFinished = finished === submissions.length;
    if (elapsedMs >= nextPrintMs || isFinished) {
      nextPrintMs = elapsedMs + QUEUE_PRINT_INTERVAL_MS;
      // BullMQ counts a waiting job that has a priority as `prioritized`.
      const { prioritized, active } = await queue.getJobCounts(
        'prioritized',
        'active',
      );
      console.log(
        `${formatSeconds(elapsedMs)}  ${String(prioritized).padStart(7)}  ${String(active).padStart(12)}  ` +
          String(finished).padStart(8),
      );
      // An API without JUDGE_VMS counts as a queue worker, so main's check lets it through.
      if (!active && !lastChangeMs && elapsedMs > NOT_TAKEN_AFTER_MS) {
        throw new Error('No API takes Submissions: is JUDGE_VMS set for it?');
      }
    }
    if (isFinished) return;
    if (elapsedMs - lastChangeMs > STALLED_AFTER_MS) {
      console.log('Nothing changes any more: giving up.');
      return;
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
}

/** Reads the unfinished Submissions and notes what is new; returns whether anything was. */
async function updateTimes(
  submissions: TimedSubmission[],
  startedAt: number,
): Promise<boolean> {
  const unfinished = new Map(
    submissions
      .filter(({ doneMs }) => doneMs === null)
      .map((submission) => [submission.id, submission]),
  );
  const rows = await prismaService.Submission.where((submission) =>
    submission.id.in([...unfinished.keys()]),
  )
    .select('id', 'status')
    .include('results', (results) => results.select('verdict'))
    .all();
  const nowMs = performance.now() - startedAt;
  let hasChanged = false;
  for (const { id, status, results } of rows) {
    const submission = unfinished.get(id)!;
    if (results.length > 0 && submission.firstResultMs === null) {
      submission.firstResultMs = nowMs;
      hasChanged = true;
    }
    if (status !== submission.status) hasChanged = true;
    submission.status = status;
    submission.verdicts = results.map(({ verdict }) => verdict);
    if (!IN_PROGRESS_STATUSES.includes(status)) {
      submission.doneMs = nowMs;
    }
  }
  return hasChanged;
}

/** One line per Submission, then the median and worst of both times. */
function printReport(submissions: readonly TimedSubmission[]): void {
  console.log('\nSubmission  source        first result     done  outcome');
  for (const submission of submissions) {
    const { id, kind, firstResultMs, doneMs, status, verdicts } = submission;
    const passedCount = verdicts.filter(
      (verdict) => verdict === Verdict.ACCEPTED,
    ).length;
    const passed =
      status === SubmissionStatus.DONE
        ? ` ${passedCount}/${verdicts.length}`
        : '';
    console.log(
      `${String(id).padStart(10)}  ${kind.padEnd(12)}  ${formatSeconds(firstResultMs).padStart(12)}  ` +
        `${formatSeconds(doneMs)}  ${status}${passed}`,
    );
  }
  console.log('\n                 median    worst');
  printSummary(
    'first result',
    submissions.map(({ firstResultMs }) => firstResultMs),
  );
  printSummary(
    'done',
    submissions.map(({ doneMs }) => doneMs),
  );
  const unfinished = submissions.filter(({ doneMs }) => doneMs === null);
  if (unfinished.length) {
    console.log(
      `\n${unfinished.length} not finished, left out of the summary.`,
    );
    process.exitCode = 1;
  }
  const failed = submissions.filter(
    ({ status, doneMs }) => doneMs !== null && status !== SubmissionStatus.DONE,
  );
  if (failed.length) {
    console.log(
      `\n${failed.length} ended without a score: the judge is not healthy, so do not trust these times.`,
    );
    process.exitCode = 1;
  }
}

/** The median and worst of the times that were reached. */
function printSummary(label: string, times: readonly (number | null)[]): void {
  const sorted = times.filter((time) => time !== null).sort((a, b) => a - b);
  const middle = sorted.length / 2;
  const median = sorted.length
    ? (sorted[Math.ceil(middle) - 1] + sorted[Math.floor(middle)]) / 2
    : null;
  console.log(
    `${label.padEnd(14)}  ${formatSeconds(median)}  ${formatSeconds(sorted.at(-1) ?? null)}`,
  );
}

/** Milliseconds as right-aligned seconds, `   12.3s`; `-` when not reached. */
function formatSeconds(ms: number | null): string {
  return (ms === null ? '-' : `${(ms / MS_PER_SECOND).toFixed(1)}s`).padStart(
    7,
  );
}
