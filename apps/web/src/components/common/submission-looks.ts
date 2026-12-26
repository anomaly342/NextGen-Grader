import type { Submission } from '@repo/lib/submission/submission';
import type { SubmissionStatus } from '@repo/prisma';
import {
  CircleCheckIcon,
  CircleXIcon,
  ClockIcon,
  LoaderCircleIcon,
  TriangleAlertIcon,
  type LucideIcon,
} from 'lucide-react';

/** A status being worked on: its icon turns, slowly under reduced motion. */
const IN_PROGRESS_CLASS =
  'text-primary [&_svg]:animate-spin motion-reduce:[&_svg]:[animation-duration:6s]';

/** What each status shows wherever a Submission appears. DONE has no colour of its own. */
export const SUBMISSION_STATUS_LOOKS = {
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

/** Green for full points, amber for some, red for none, muted before there is a score. */
export function getScoreClass(
  score: Submission['score'],
  maxScore: Submission['problem']['maxScore'],
): string {
  if (score === null) return 'text-muted-foreground';
  if (score >= maxScore) return 'text-success';
  return score > 0 ? 'text-warning' : 'text-destructive';
}
