import { formatPoints } from '@repo/lib/classroom/points';
import { formatDateTime } from '@repo/lib/date/date-time';
import type { SubmissionStatus } from '@repo/prisma';
import {
  CircleCheckIcon,
  CircleXIcon,
  ClockIcon,
  LoaderCircleIcon,
  TriangleAlertIcon,
  UploadIcon,
  type LucideIcon,
} from 'lucide-react';
import Link from 'next/link';
import type { Problem, SubmissionItem } from '@/lib/problems';

/** A status being worked on: its icon turns, slowly under reduced motion. */
const IN_PROGRESS_CLASS =
  'text-primary [&_svg]:animate-spin motion-reduce:[&_svg]:[animation-duration:6s]';

/** What each status shows on a row. DONE takes its score's colour. */
const STATUS_LOOKS = {
  QUEUED: {
    label: 'Waiting',
    icon: ClockIcon,
    className: 'text-muted-foreground',
  },
  COMPILING: {
    label: 'Compiling',
    icon: LoaderCircleIcon,
    className: IN_PROGRESS_CLASS,
  },
  JUDGING: {
    label: 'Judging',
    icon: LoaderCircleIcon,
    className: IN_PROGRESS_CLASS,
  },
  DONE: { label: 'Done', icon: CircleCheckIcon, className: '' },
  COMPILE_ERROR: {
    label: 'Compile error',
    icon: CircleXIcon,
    className: 'text-destructive',
  },
  JUDGE_ERROR: {
    label: 'Judge error',
    icon: TriangleAlertIcon,
    className: 'text-warning',
  },
} as const satisfies Record<
  SubmissionStatus,
  { label: string; icon: LucideIcon; className: string }
>;

/** Submissions in the order given, each row linking to its Submission; or a line saying there are none. */
export function SubmissionRows({
  submissions,
  maxScore,
}: {
  submissions: readonly SubmissionItem[];
  maxScore: Problem['maxScore'];
}) {
  if (submissions.length === 0) {
    return (
      <p className="text-muted-foreground mt-1.5 mb-1 flex items-center gap-2.5 text-sm">
        <span className="bg-icon-well flex size-8 items-center justify-center rounded-full">
          <UploadIcon aria-hidden className="size-4" />
        </span>
        No Submissions yet.
      </p>
    );
  }
  return (
    <ul>
      {submissions.map((submission) => (
        <SubmissionRow
          key={submission.id}
          submission={submission}
          maxScore={maxScore}
        />
      ))}
    </ul>
  );
}

/** One Submission: when it was sent (the whole row links to it), its status, "late", and its score. */
function SubmissionRow({
  submission: { id, status, createdAt, score, isLate },
  maxScore,
}: {
  submission: SubmissionItem;
  maxScore: Problem['maxScore'];
}) {
  const { label, icon: Icon, className } = STATUS_LOOKS[status];
  const scoreClass = getScoreClass(score, maxScore);
  return (
    <li className="hover:bg-background has-[a:focus-visible]:ring-ring/50 border-divider relative -mx-2 flex items-center justify-between gap-3 rounded-lg border-t px-2 py-2.5 has-[a:focus-visible]:ring-3">
      <div className="flex min-w-0 flex-col gap-0.5">
        <Link
          href={`/submissions/${id}`}
          className="text-sm outline-none after:absolute after:inset-0 after:rounded-lg"
        >
          {formatDateTime(createdAt)}
        </Link>
        <span
          className={`inline-flex items-center gap-1.5 text-[13px] leading-4.5 font-medium ${className || scoreClass}`}
        >
          <Icon aria-hidden className="size-3.5 shrink-0" />
          {label}
        </span>
      </div>
      <span className="inline-flex shrink-0 items-center gap-1.5">
        {isLate && (
          <span className="bg-warning-muted text-warning rounded-full px-1.75 py-px text-xs font-medium">
            late
          </span>
        )}
        <span className={`text-sm font-medium tabular-nums ${scoreClass}`}>
          {score === null ? '—' : `${formatPoints(score)} / ${maxScore}`}
        </span>
      </span>
    </li>
  );
}

/** Green for full points, amber for some, red for none, muted before there is a score. */
function getScoreClass(
  score: SubmissionItem['score'],
  maxScore: Problem['maxScore'],
): string {
  if (score === null) return 'text-muted-foreground';
  if (score >= maxScore) return 'text-success';
  return score > 0 ? 'text-warning' : 'text-destructive';
}
