import { formatLimits } from '@repo/lib/classroom/limits';
import { formatPoints } from '@repo/lib/classroom/points';
import { formatMemory, formatRunTime } from '@repo/lib/submission/run-usage';
import type {
  Submission,
  SubmissionTestcase,
} from '@repo/lib/submission/submission';
import {
  SubmissionStatus,
  TestcaseVisibility,
  Verdict,
} from '@repo/prisma/enums';
import {
  CircleCheckIcon,
  CircleDashedIcon,
  CircleXIcon,
  ClockIcon,
  CpuIcon,
  TriangleAlertIcon,
  ZapIcon,
  type LucideIcon,
} from 'lucide-react';
import { SampleTexts } from '@/components/submission/sample-texts';

/** What a verdict, or the lack of one, shows on its test case. */
const VERDICT_LOOKS = {
  ACCEPTED: {
    label: 'Accepted',
    icon: CircleCheckIcon,
    className: 'text-success',
  },
  WRONG_ANSWER: {
    label: 'Wrong answer',
    icon: CircleXIcon,
    className: 'text-destructive font-medium',
  },
  TIME_LIMIT: {
    label: 'Time limit',
    icon: ClockIcon,
    className: 'text-destructive font-medium',
  },
  MEMORY_LIMIT: {
    label: 'Memory limit',
    icon: CpuIcon,
    className: 'text-destructive font-medium',
  },
  RUNTIME_ERROR: {
    label: 'Runtime error',
    icon: ZapIcon,
    className: 'text-destructive font-medium',
  },
  NOT_JUDGED_YET: {
    label: 'Not judged yet',
    icon: CircleDashedIcon,
    className: 'text-muted-foreground',
  },
  JUDGE_ERROR: {
    label: 'Judge error',
    icon: TriangleAlertIcon,
    className: 'bg-warning-muted text-warning font-medium',
  },
} as const satisfies Record<
  Verdict | 'NOT_JUDGED_YET' | 'JUDGE_ERROR',
  { label: string; icon: LucideIcon; className: string }
>;

/** A smaller share of a limit is drawn as this much, so that the bar can be seen. */
const MIN_BAR_PERCENT = 2;

const KB_PER_MB = 1024;

/** Every test case in order, each filled in as it is judged. */
export function TestcaseResults({
  testcases,
  status,
  problem,
}: Pick<Submission, 'testcases' | 'status' | 'problem'>) {
  return (
    <section
      aria-labelledby="h-tests"
      className="@container flex flex-col gap-2.5"
    >
      <h2 id="h-tests" className="px-1 text-base font-medium">
        Test cases
      </h2>
      <ul className="flex flex-col gap-2">
        {testcases.map((testcase) => (
          <li key={testcase.position}>
            <TestcaseCard
              testcase={testcase}
              // A Judge error leaves its test cases without a Result for good.
              isJudgeError={
                status === SubmissionStatus.JUDGE_ERROR && !testcase.result
              }
              problem={problem}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}

/** One test case: verdict, time and memory against their limits, and points; a Sample one also its data and the Student's output. */
function TestcaseCard({
  testcase,
  isJudgeError,
  problem,
}: {
  testcase: SubmissionTestcase;
  isJudgeError: boolean;
  problem: Pick<Submission['problem'], 'timeLimitMs' | 'memoryLimitMb'>;
}) {
  const { position, visibility, points, timeLimitMs, memoryLimitMb, result } =
    testcase;
  const {
    label,
    icon: Icon,
    className,
  } = VERDICT_LOOKS[
    result?.verdict ?? (isJudgeError ? 'JUDGE_ERROR' : 'NOT_JUDGED_YET')
  ];
  const isSample = visibility === TestcaseVisibility.SAMPLE;
  const hasLostPoints =
    result !== null && result.verdict !== Verdict.ACCEPTED && points > 0;
  return (
    <article
      aria-label={`Test case ${position}${isSample ? ', Sample' : ''}, ${label}`}
      className={`bg-card shadow-card rounded-xl px-4 py-3 @min-[560px]:px-5 ${isSample ? '@min-[560px]:pb-4' : ''}`}
    >
      <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-2.5 gap-y-2 @min-[560px]:min-h-7 @min-[560px]:grid-cols-[28px_minmax(0,1fr)_104px_126px_80px] @min-[560px]:gap-x-3">
        <span className="text-muted-foreground min-w-7 font-mono text-[13px] leading-4.5">
          #{position}
        </span>
        <span className="flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-1">
          <span
            // A new verdict is a new element, so that it fades in.
            key={label}
            className={`-ml-1.75 inline-flex items-center gap-1.5 rounded-md px-1.75 py-0.75 text-sm whitespace-nowrap ${result ? 'animate-in fade-in duration-180 ease-out motion-reduce:animate-none' : ''} ${className}`}
          >
            <Icon aria-hidden className="size-3.75 shrink-0" />
            {label}
          </span>
          {isSample && <Tag>Sample</Tag>}
          {(timeLimitMs !== null || memoryLimitMb !== null) && (
            <Tag>Own limits</Tag>
          )}
        </span>
        <span
          className={`justify-self-end text-sm whitespace-nowrap tabular-nums @min-[560px]:order-last ${hasLostPoints ? '' : 'text-muted-foreground'}`}
        >
          {result ? formatPoints(result.earnedPoints) : '—'} /{' '}
          {formatPoints(points)} pts
        </span>
        <span
          // On one line the meters still hold their columns after a Judge error.
          className={`col-span-3 grid-cols-2 gap-4 @min-[560px]:contents ${isJudgeError ? 'invisible hidden' : 'grid'}`}
        >
          <LimitMeters
            result={result}
            timeLimitMs={timeLimitMs ?? problem.timeLimitMs}
            memoryLimitMb={memoryLimitMb ?? problem.memoryLimitMb}
          />
        </span>
      </div>
      {isSample && (
        <SampleTexts
          testcase={testcase}
          noOutputLabel={isJudgeError ? 'Not judged' : 'Not judged yet'}
        />
      )}
    </article>
  );
}

/** A short muted fact beside the verdict. */
function Tag({ children }: { children: string }) {
  return (
    <span className="text-muted-foreground text-[13px] leading-4.5 whitespace-nowrap">
      {children}
    </span>
  );
}

/** The run's time and memory, each against its limit; both empty until it is judged. */
function LimitMeters({
  result,
  timeLimitMs,
  memoryLimitMb,
}: {
  result: SubmissionTestcase['result'];
  timeLimitMs: number;
  memoryLimitMb: number;
}) {
  const { timeLimit, memoryLimit } = formatLimits(timeLimitMs, memoryLimitMb);
  return (
    <>
      <LimitMeter
        name="Time"
        used={result && formatRunTime(result.timeMs)}
        limit={timeLimit}
        usedPercent={((result?.timeMs ?? 0) / timeLimitMs) * 100}
        isOver={result?.verdict === Verdict.TIME_LIMIT}
      />
      <LimitMeter
        name="Memory"
        used={result && formatMemory(result.memoryKb)}
        limit={memoryLimit}
        usedPercent={
          ((result?.memoryKb ?? 0) / (memoryLimitMb * KB_PER_MB)) * 100
        }
        isOver={result?.verdict === Verdict.MEMORY_LIMIT}
      />
    </>
  );
}

/** What a run used out of a limit, in words and as a thin bar; red, full and "> limit" when it was stopped for going over. */
function LimitMeter({
  name,
  used,
  limit,
  usedPercent,
  isOver,
}: {
  name: 'Time' | 'Memory';
  /** null = not judged. */
  used: string | null;
  limit: string | null;
  usedPercent: number;
  isOver: boolean;
}) {
  const barPercent = isOver
    ? 100
    : Math.min(100, Math.max(MIN_BAR_PERCENT, usedPercent));
  return (
    <span className="flex min-w-0 flex-col gap-1.25">
      <span className="text-muted-foreground font-mono text-xs whitespace-nowrap">
        <span className="sr-only">{name}: </span>
        <span className={isOver ? 'text-destructive' : ''}>
          {isOver ? `> ${limit}` : (used ?? '—')}
        </span>{' '}
        / {limit}
      </span>
      <span
        aria-hidden
        className="bg-divider block h-1 overflow-hidden rounded-full"
      >
        <span
          className={`block h-full rounded-full transition-[width] duration-300 ease-out motion-reduce:transition-none ${isOver ? 'bg-destructive' : 'bg-primary'}`}
          style={{ width: used === null ? 0 : `${barPercent}%` }}
        />
      </span>
    </span>
  );
}
