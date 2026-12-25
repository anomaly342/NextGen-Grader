import { formatLimits } from '@repo/lib/classroom/limits';
import type { LateTimeLabel } from '@repo/lib/date/late-time';
import { BanIcon } from 'lucide-react';
import { useId } from 'react';
import type { Problem } from '@/lib/problems';

/** The Problem's limits and the Section's late rules. */
export function ProblemRules({
  problem,
  lateTime,
  className,
}: {
  problem: Problem;
  /** null = never late, so there are no late rules to show. */
  lateTime: LateTimeLabel | null;
  /** Where on the page it shows. */
  className: string;
}) {
  const headingId = useId();
  const [timeLimit, memoryLimit] = formatLimits(
    problem.timeLimitMs,
    problem.memoryLimitMb,
  );
  const hasOwnLimits = problem.testcases.some(
    ({ timeLimitMs, memoryLimitMb }) =>
      timeLimitMs !== null || memoryLimitMb !== null,
  );
  return (
    <section
      aria-labelledby={headingId}
      className={`bg-card shadow-card flex-col gap-2 rounded-xl px-4 py-5 md:p-6 ${className}`}
    >
      <h2 id={headingId} className="text-base leading-6 font-medium">
        Rules
      </h2>
      <dl className="[&>div]:border-divider [&_dt]:text-muted-foreground flex flex-col [&_dd]:inline-flex [&_dd]:items-center [&_dd]:gap-1.5 [&_dd]:text-right [&_dd]:text-sm [&_dt]:text-[13px] [&_dt]:leading-4.5 [&>div]:flex [&>div]:items-baseline [&>div]:justify-between [&>div]:gap-4 [&>div]:py-2 [&>div:not(:first-child)]:border-t">
        <div>
          <dt>Time limit</dt>
          <dd className="font-mono">{timeLimit}</dd>
        </div>
        <div>
          <dt>Memory limit</dt>
          <dd className="font-mono">{memoryLimit}</dd>
        </div>
        <div>
          <dt>Due</dt>
          <dd>{lateTime?.time ?? 'No due date'}</dd>
        </div>
        {lateTime && (
          <div>
            <dt>Late Submissions</dt>
            {problem.allowLateSubmissions ? (
              <dd>{getPenaltyText(problem.latePenaltyPct)}</dd>
            ) : (
              <dd className="text-destructive font-medium">
                <BanIcon aria-hidden className="size-3.5 shrink-0" />
                Not accepted
              </dd>
            )}
          </div>
        )}
      </dl>
      {hasOwnLimits && (
        <p className="text-muted-foreground border-divider border-t pt-2 text-[13px] leading-4.5">
          Some test cases have their own limits. They’re shown next to those
          tests.
        </p>
      )}
    </section>
  );
}

/** What a late Submission costs. */
function getPenaltyText(latePenaltyPct: Problem['latePenaltyPct']): string {
  if (latePenaltyPct === 0) return 'Accepted, no penalty';
  return `Accepted, lose ${latePenaltyPct}%`;
}
