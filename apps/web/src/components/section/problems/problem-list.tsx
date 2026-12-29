'use client';

import {
  GRADE_STATUS,
  type GradeStatus,
} from '@repo/lib/classroom/grade-status';
import {
  getOptionalProgressText,
  type OptionalProgressText,
} from '@repo/lib/classroom/optional-progress';
import { formatPoints } from '@repo/lib/classroom/points';
import { formatLateTime, type LateTimeLabel } from '@repo/lib/date/late-time';
import { LATE_CLOSED_MESSAGE } from '@repo/lib/submission/submission-message';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@repo/ui/collapsible';
import { Popover, PopoverContent, PopoverTrigger } from '@repo/ui/popover';
import { Progress } from '@repo/ui/progress';
import { ToggleGroup, ToggleGroupItem } from '@repo/ui/toggle-group';
import {
  CheckIcon,
  ChevronDownIcon,
  CircleCheckIcon,
  CircleIcon,
  ClockIcon,
  ContrastIcon,
  FileTextIcon,
  InfoIcon,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import { useQueryState } from 'nuqs';
import { useEffect, useId, useState } from 'react';
import { OptionalMark } from '@/components/section/optional-mark';
import { useLocalStorage } from '@/hooks/use-local-storage';
import {
  PROBLEM_ORDER_PARSER,
  PROBLEMS_STORAGE_KEY,
  sortProblems,
  type ProblemItem,
  type ProblemOrder,
  type Problems,
} from '@/lib/problems';

/** The order control's options, as the design labels them. */
const ORDER_OPTIONS = [
  { order: 'default', label: 'Default' },
  { order: 'due', label: 'Due soon' },
] as const satisfies readonly { order: ProblemOrder; label: string }[];

/** How a row shows where the Student stands. */
interface StatusLook {
  readonly label: string;
  readonly icon: LucideIcon;
  readonly className: string;
}

const SOLVED_LOOK: StatusLook = {
  label: 'Solved',
  icon: CircleCheckIcon,
  className: 'text-success',
};

const TRIED_LOOK: StatusLook = {
  label: 'Tried',
  icon: ContrastIcon,
  className: 'text-warning',
};

/** What each status shows on a row. Late work that counts looks like on-time work: the late time is on the row. */
const STATUS_LOOKS: Readonly<Record<GradeStatus, StatusLook>> = {
  NOT_TRIED: {
    label: 'Not tried',
    icon: CircleIcon,
    className: 'text-muted-foreground',
  },
  SOLVED_LATE: {
    label: 'Solved late',
    icon: ClockIcon,
    className: 'text-destructive',
  },
  LATE_NOT_COUNTED: TRIED_LOOK,
  SOLVED_LATE_COUNTED: SOLVED_LOOK,
  TRIED_LATE_COUNTED: TRIED_LOOK,
  SOLVED: SOLVED_LOOK,
  TRIED: TRIED_LOOK,
};

/** The Optional progress bar: 6px tall, in the Optional accent. */
const OPTIONAL_PROGRESS_CLASS =
  '**:data-[slot=progress-track]:h-1.5 **:data-[slot=progress-track]:bg-optional-muted **:data-[slot=progress-indicator]:rounded-full **:data-[slot=progress-indicator]:bg-optional';

/**
 * The Problems tab: Mandatory and Optional groups of rows, each linking to its
 * Problem, an Optional progress block, and an order control kept in the URL
 * (`?order=`) and remembered in this browser, the URL winning.
 */
export function ProblemList({ problems }: { problems: Problems }) {
  const [urlOrder, setOrder] = useQueryState(
    'order',
    PROBLEM_ORDER_PARSER.withOptions({ history: 'push' }),
  );
  const { readObject, writeObject } = useLocalStorage(PROBLEMS_STORAGE_KEY);
  const orderLabelId = useId();
  const order = urlOrder ?? 'default';

  // An order the URL lacks takes the saved one, then the default; replacing the history entry, so Back leaves the tab.
  useEffect(() => {
    if (urlOrder !== null) return;
    void setOrder(parseSavedOrder(readObject()), { history: 'replace' });
  }, [urlOrder, setOrder, readObject]);

  if (problems.items.length === 0) return <ProblemsEmptyState />;

  const { MANDATORY: mandatory = [], OPTIONAL: optional = [] } = Object.groupBy(
    problems.items,
    ({ problemKind }) => problemKind,
  );
  const now = new Date();
  const progress = describeOptionalProgress(problems);

  return (
    <>
      <h1 className="sr-only">Problems</h1>
      <div className="-my-3 flex flex-wrap items-center justify-start gap-x-3 gap-y-2 md:justify-end">
        <span
          id={orderLabelId}
          className="text-muted-foreground text-[13px] leading-4.5"
        >
          Order
        </span>
        <ToggleGroup
          aria-labelledby={orderLabelId}
          value={[order]}
          onValueChange={(values: string[]) => {
            const chosen = PROBLEM_ORDER_PARSER.parse(values[0] ?? '');
            if (chosen === null) return;
            writeObject({ ...readObject(), order: chosen });
            void setOrder(chosen);
          }}
          spacing={0}
          className="bg-toggle-track flex-[1_1_100%] gap-0 rounded-[10px] p-[3px] md:flex-none"
        >
          {ORDER_OPTIONS.map(({ order: optionOrder, label }) => (
            <ToggleGroupItem
              key={optionOrder}
              value={optionOrder}
              // 30px tall as designed; the ::after reaches the repo's 44px touch target without changing the look.
              className="text-muted-foreground data-pressed:bg-card data-pressed:text-foreground hover:text-muted-foreground data-pressed:hover:text-foreground relative h-auto min-h-7.5 min-w-0 flex-1 rounded-lg! px-3 text-sm font-normal whitespace-nowrap group-data-[spacing=0]/toggle-group:px-3 after:absolute after:inset-x-0 after:-inset-y-1.75 hover:bg-transparent data-pressed:font-medium data-pressed:shadow-[0_1px_2px_rgb(22_29_43/0.12)]"
            >
              {label}
            </ToggleGroupItem>
          ))}
        </ToggleGroup>
      </div>
      {mandatory.length > 0 && (
        <ProblemGroup title="Mandatory">
          <ProblemRows problems={sortProblems(mandatory, order)} now={now} />
        </ProblemGroup>
      )}
      {optional.length > 0 && (
        <ProblemGroup
          title="Optional"
          isOptional
          className={mandatory.length > 0 ? '-mt-4' : ''}
          aside={progress && <OptionalProgressText progress={progress} />}
        >
          {progress && <OptionalProgressBar progress={progress} />}
          <ProblemRows problems={sortProblems(optional, order)} now={now} />
        </ProblemGroup>
      )}
    </>
  );
}

/** One group of Problems under a heading that folds it away. */
function ProblemGroup({
  title,
  isOptional = false,
  className = '',
  aside = null,
  children,
}: {
  title: string;
  /** Marks the heading with the Optional accent. */
  isOptional?: boolean;
  className?: string;
  /** Shown beside the heading while the group is open. */
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  const headingId = useId();
  const [isOpen, setIsOpen] = useState(true);
  return (
    <Collapsible
      open={isOpen}
      onOpenChange={setIsOpen}
      render={
        <section
          aria-labelledby={headingId}
          className={`flex flex-col ${className}`}
        />
      }
    >
      <div className="flex flex-wrap items-center gap-x-4">
        <h2
          id={headingId}
          className="-mx-2 flex-[0_1_auto] text-base leading-6 font-medium"
        >
          <CollapsibleTrigger className="group/trigger focus-visible:ring-ring/50 flex min-h-11 w-full flex-wrap items-center gap-x-2.5 gap-y-1 rounded-lg px-2 text-left focus-visible:ring-3 focus-visible:outline-none">
            <ChevronDownIcon
              aria-hidden
              className="text-muted-foreground size-4 shrink-0 transition-transform duration-150 group-data-panel-closed/trigger:-rotate-90 motion-reduce:transition-none"
            />
            <span className="inline-flex items-center gap-2">
              {isOptional && <OptionalMark />}
              {title}
            </span>
          </CollapsibleTrigger>
        </h2>
        {isOpen && aside}
      </div>
      <CollapsibleContent className="flex flex-col">
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
}

/** "N of T pts · reach T pts for …", beside the Optional heading; green with a check once the target is reached. */
function OptionalProgressText({ progress }: { progress: OptionalProgress }) {
  return (
    <p
      className={`m-0 flex flex-[1_1_200px] items-start gap-1.5 text-[13px] leading-4.5 ${progress.isReached ? 'text-success' : 'text-muted-foreground'}`}
    >
      {progress.isReached && (
        <CheckIcon
          aria-hidden
          strokeWidth={2.4}
          className="mt-0.5 size-[15px] shrink-0"
        />
      )}
      <span>
        <span
          className={`font-medium tabular-nums ${progress.isReached ? 'text-success' : 'text-foreground'}`}
        >
          {progress.amount}
        </span>{' '}
        · {progress.goal}
      </span>
    </p>
  );
}

/** The bar toward the Optional target, under the Optional heading; `Progress` keeps it full above the target. */
function OptionalProgressBar({ progress }: { progress: OptionalProgress }) {
  return (
    <Progress
      value={progress.score}
      max={progress.target}
      aria-label={`${progress.amount} · ${progress.goal}`}
      getAriaValueText={() => progress.amount}
      className={`max-w-full flex-col pt-1 pb-2.5 md:max-w-110 ${OPTIONAL_PROGRESS_CLASS}`}
    />
  );
}

/** The rows of one group, in the order given. */
function ProblemRows({
  problems,
  now,
}: {
  problems: readonly ProblemItem[];
  /** For the late time's wording only. */
  now: Date;
}) {
  return (
    <ul className="-mt-1 flex flex-col">
      {problems.map((problem) => (
        <ProblemRow key={problem.problemId} problem={problem} now={now} />
      ))}
    </ul>
  );
}

/** One Problem: its title (the whole row links to it), late time, progress and points. */
function ProblemRow({ problem, now }: { problem: ProblemItem; now: Date }) {
  const lateTime =
    problem.lateAfter === null ? null : formatLateTime(problem.lateAfter, now);
  return (
    <li className="hover:bg-background has-[a:focus-visible]:ring-ring/50 border-divider relative -mx-3 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-lg border-t px-3 py-3.5 has-[a:focus-visible]:ring-3">
      <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-1">
        <Link
          href={`/problems/${problem.problemId}`}
          className="text-[15px] leading-5.5 font-medium wrap-anywhere outline-none after:absolute after:inset-0 after:rounded-lg"
        >
          {problem.title}
        </Link>
        {/* Without a late time the line stays, hidden, so every row keeps the same height. */}
        <span
          className={`inline-flex items-start gap-1.5 text-[13px] leading-4.5 ${getLateTimeClass(lateTime)}`}
        >
          <ClockIcon aria-hidden className="mt-0.5 size-3.5 shrink-0" />
          {lateTime?.text ?? 'No due date'}
        </span>
      </div>
      <div className="grid flex-[1_1_100%] grid-cols-[94px_auto_88px_26px] items-center justify-start gap-x-2 text-[13px] leading-4.5 md:flex-none md:justify-end">
        <StatusLabel status={problem.status} />
        <span aria-hidden className="text-input">
          ·
        </span>
        <span
          className={`justify-self-start whitespace-nowrap tabular-nums ${problem.bestScore === null ? 'text-muted-foreground' : ''}`}
        >
          {problem.bestScore === null ? '—' : formatPoints(problem.bestScore)} /{' '}
          {problem.maxScore} pts
        </span>
        {problem.status === GRADE_STATUS.SOLVED_LATE && (
          <Popover>
            <PopoverTrigger
              openOnHover
              aria-label="Why 0 points?"
              // 44px touch target centred on the 26px column without growing the row, as designed.
              className="text-muted-foreground focus-visible:ring-ring/50 relative z-10 -mx-[9px] -my-3 flex size-11 items-center justify-center rounded-lg focus-visible:ring-3 focus-visible:outline-none"
            >
              <InfoIcon aria-hidden className="size-4" />
            </PopoverTrigger>
            <PopoverContent className="w-auto max-w-64 text-[13px] leading-4.5">
              {LATE_CLOSED_MESSAGE}
            </PopoverContent>
          </Popover>
        )}
      </div>
    </li>
  );
}

/** Solved, Solved late, Tried or Not tried, with its icon and colour. */
function StatusLabel({ status }: { status: GradeStatus }) {
  const { label, icon: Icon, className } = STATUS_LOOKS[status];
  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium whitespace-nowrap ${className}`}
    >
      <Icon aria-hidden className="size-4 shrink-0" />
      {label}
    </span>
  );
}

/** Shown when the Section has no opened Problems. */
function ProblemsEmptyState() {
  return (
    <div className="flex flex-col items-center gap-2.5 px-4 py-14 text-center">
      <h1 className="sr-only">Problems</h1>
      <span className="bg-icon-well text-muted-foreground flex size-12 items-center justify-center rounded-full">
        <FileTextIcon aria-hidden className="size-5.5" />
      </span>
      <h2 className="mt-1 text-lg leading-6.5 font-medium">No Problems yet</h2>
      <p className="text-muted-foreground max-w-90 text-[15px] leading-5.5">
        Your Teacher hasn’t opened any. They’ll show up here when they do.
      </p>
    </div>
  );
}

/** The late-time line's colour, or hidden (space kept) when the Problem has no late time. */
function getLateTimeClass(lateTime: LateTimeLabel | null): string {
  if (lateTime === null) return 'invisible';
  return lateTime.isSoon ? 'text-warning' : 'text-muted-foreground';
}

/** The order saved in this browser, or the default when none is saved or it is not one offered. */
function parseSavedOrder(
  saved: Readonly<Record<string, unknown>>,
): ProblemOrder {
  const { order } = saved;
  return (
    (typeof order === 'string' && PROBLEM_ORDER_PARSER.parse(order)) ||
    'default'
  );
}

/** The Optional progress block's numbers and words. */
interface OptionalProgress extends OptionalProgressText {
  /** The Optional score; may be above `target`. */
  readonly score: number;
  readonly target: number;
}

/** The Optional progress block from the API's Optional score; null when the Classroom has no Optional target. */
function describeOptionalProgress({
  gradingMode,
  optionalTarget,
  optionalScore,
}: Problems): OptionalProgress | null {
  if (optionalTarget === null || optionalScore === null) return null;
  return {
    score: optionalScore,
    target: optionalTarget,
    ...getOptionalProgressText(gradingMode, optionalScore, optionalTarget),
  };
}
