import { formatPoints } from '@repo/lib/classroom/points';
import type { Submission } from '@repo/lib/submission/submission';
import { getSubmissionMessage } from '@repo/lib/submission/submission-message';
import {
  getPointsSoFar,
  isWaitingForJudge,
} from '@repo/lib/submission/submission-progress';
import { SubmissionStatus } from '@repo/prisma/enums';
import { Progress } from '@repo/ui/progress';
import {
  getScoreClass,
  SUBMISSION_STATUS_LOOKS,
} from '@/components/common/submission-looks';

/** The Submission's status, score and what they mean, read out as they change; while it is judged, how far along it is. */
export function ResultCard({ submission }: { submission: Submission }) {
  const { status, hasHealthyWorker, testcases } = submission;
  const isWaiting = isWaitingForJudge(status, hasHealthyWorker);
  const judgedCount = testcases.filter(({ result }) => result !== null).length;
  const {
    label,
    icon: Icon,
    className,
  } = SUBMISSION_STATUS_LOOKS[isWaiting ? SubmissionStatus.QUEUED : status];
  const isJudging = status === SubmissionStatus.JUDGING && !isWaiting;
  return (
    <section
      aria-label="Result"
      className="bg-card shadow-card relative overflow-hidden rounded-xl px-4 pt-3 pb-4 md:px-6 md:pt-4 md:pb-5"
    >
      <div aria-live="polite" className="flex flex-col gap-1.5">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <span
            className={`inline-flex items-center gap-2 text-lg leading-6.5 font-medium whitespace-nowrap ${className}`}
          >
            <Icon aria-hidden className="size-5 shrink-0" />
            {isWaiting ? 'Waiting for a judge' : label}
            {isJudging && ` ${judgedCount} / ${testcases.length}`}
          </span>
          <span className="inline-flex flex-wrap items-center justify-end gap-x-2.5 gap-y-0.5">
            <LatePill submission={submission} />
            <Score submission={submission} />
          </span>
        </div>
        <p className="text-muted-foreground min-h-5 max-w-[68ch] text-sm">
          {getSubmissionMessage(submission)}
        </p>
      </div>
      {isJudging && (
        <Progress
          value={judgedCount}
          max={testcases.length}
          aria-label="Test cases judged"
          className="**:data-[slot=progress-track]:bg-sidebar-accent absolute inset-x-0 bottom-0 **:data-[slot=progress-indicator]:duration-300 **:data-[slot=progress-indicator]:ease-out **:data-[slot=progress-track]:rounded-none **:data-[slot=progress-indicator]:motion-reduce:transition-none"
        />
      )}
    </section>
  );
}

/** "late" on a scored Submission sent after the late time, with the percent it cost. */
function LatePill({
  submission: { status, isLate, problem },
}: {
  submission: Submission;
}) {
  if (status !== SubmissionStatus.DONE || !isLate) return null;
  const hasPenalty = problem.allowLateSubmissions && problem.latePenaltyPct > 0;
  return (
    <span className="bg-divider text-badge-foreground rounded-full px-2.25 py-0.5 text-[13px] leading-4.5 whitespace-nowrap">
      {hasPenalty ? `late −${problem.latePenaltyPct}%` : 'late'}
    </span>
  );
}

/** The score out of the Problem's points; a Judge error's points so far, which are not a score; or a dash. */
function Score({
  submission: { status, score, isLate, problem, testcases },
}: {
  submission: Submission;
}) {
  const points = score ?? getPointsSoFar(status, testcases);
  if (points === null) {
    return (
      <span className="text-muted-foreground text-[28px] leading-11 font-medium tracking-[-0.02em]">
        <span className="sr-only">No score yet</span>
        <span aria-hidden>—</span>
      </span>
    );
  }
  const isFinal = score !== null;
  const isLateWhileClosed = isLate && !problem.allowLateSubmissions;
  const scoreUnit = isLateWhileClosed ? 'pts' : `/ ${problem.maxScore} pts`;
  return (
    <span className="animate-in fade-in inline-flex items-baseline gap-1.5 whitespace-nowrap tabular-nums duration-180 ease-out motion-reduce:animate-none">
      {isFinal && <span className="sr-only">Score: </span>}
      <span
        className={`leading-11 font-medium tracking-[-0.02em] ${isFinal ? `text-[40px] ${getScoreClass(score, problem.maxScore)}` : 'text-2xl'}`}
      >
        {formatPoints(points)}
      </span>
      <span className="text-muted-foreground text-base">
        {isFinal ? scoreUnit : 'pts so far'}
      </span>
    </span>
  );
}
