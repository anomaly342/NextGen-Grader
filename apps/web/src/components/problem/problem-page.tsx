import { SUBMIT_STATUS } from '@repo/lib/classroom/submit-status';
import { formatLateTime } from '@repo/lib/date/late-time';
import { ProblemKind } from '@repo/prisma/enums';
import { Alert, AlertDescription } from '@repo/ui/alert';
import {
  ArrowDownIcon,
  ArrowRightIcon,
  ClockIcon,
  LockIcon,
} from 'lucide-react';
import Link from 'next/link';
import { PageBreadcrumb } from '@/components/common/page-breadcrumb';
import { ProblemRules } from '@/components/problem/problem-rules';
import { ProblemStatement } from '@/components/problem/problem-statement';
import { SubmissionRows } from '@/components/problem/submission-rows';
import { SubmitCard } from '@/components/problem/submit-card';
import { TestcaseList } from '@/components/problem/testcase-list';
import type { Problem, SubmissionItem } from '@/lib/problems';
import { getSectionPath } from '@/lib/section-path';

/**
 * The Problem page: the statement and test cases on the left; submitting, the
 * rules and the newest Submissions on the right. Where the two columns do not
 * fit (under 916px, measured on the page and not the window, because the
 * sidebar opens and closes) the right one goes below, the rules move above
 * the statement and a link jumps to Submit.
 */
export function ProblemPage({
  problem,
  submissions,
  now,
}: {
  problem: Problem;
  /** The few newest, newest first. */
  submissions: readonly SubmissionItem[];
  /** For the late time's wording only. */
  now: Date;
}) {
  const lateTime =
    problem.lateAfter === null ? null : formatLateTime(problem.lateAfter, now);
  return (
    <main className="mx-auto w-full max-w-350 flex-1 px-3 pt-3 pb-6 md:p-5">
      <div className="@container flex flex-col gap-4">
        <PageBreadcrumb
          items={[
            { label: 'Classrooms', href: '/classrooms' },
            {
              label: problem.classroom.name,
              href: getSectionPath(problem.classroom, 'overview'),
            },
            {
              label: 'Problems',
              href: getSectionPath(problem.classroom, 'problems'),
            },
          ]}
        />

        {problem.submitStatus === SUBMIT_STATUS.CLASSROOM_CLOSED && (
          <Alert
            role="status"
            className="bg-warning-muted *:[svg]:text-warning border-0 px-3.5 py-3 has-[>svg]:gap-x-2.5"
          >
            <LockIcon aria-hidden />
            <AlertDescription className="text-foreground text-pretty">
              This Classroom is closed. You can still read everything here.
            </AlertDescription>
          </Alert>
        )}

        <header className="flex flex-col gap-2 px-1">
          <h1 className="text-2xl leading-tight font-medium tracking-[-0.01em] wrap-anywhere md:text-[28px]">
            {problem.title}
          </h1>
          <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-sm">
            <span className="bg-divider text-badge-foreground inline-flex items-center gap-1.5 rounded-sm px-2 py-0.5 text-xs leading-4.5 font-medium tracking-[0.01em]">
              {problem.problemKind === ProblemKind.OPTIONAL ? (
                <>
                  <span
                    aria-hidden
                    className="bg-optional size-1.75 rotate-45 rounded-xs"
                  />
                  Optional
                </>
              ) : (
                'Mandatory'
              )}
            </span>
            <span>{problem.maxScore} pts</span>
            {lateTime && (
              <span
                className={`inline-flex items-center gap-1.5 ${lateTime.isPast ? 'text-destructive' : 'text-muted-foreground'}`}
              >
                <ClockIcon aria-hidden className="size-3.75 shrink-0" />
                {lateTime.text}
              </span>
            )}
            <a
              href="#submit"
              className="text-primary focus-visible:ring-ring/50 -my-3 inline-flex min-h-11 items-center gap-1 rounded-md font-medium focus-visible:ring-3 focus-visible:outline-none @min-[916px]:hidden"
            >
              Jump to Submit
              <ArrowDownIcon aria-hidden className="size-3.5" />
            </a>
          </div>
        </header>

        <div className="flex flex-col gap-4 @min-[916px]:flex-row @min-[916px]:items-start">
          <div className="flex min-w-0 flex-col gap-4 @min-[916px]:flex-[999_1_560px]">
            <ProblemRules
              problem={problem}
              lateTime={lateTime}
              className="flex @min-[916px]:hidden"
            />
            <div className="bg-card shadow-card flex flex-col gap-6 rounded-xl px-4 py-5 md:p-6">
              <ProblemStatement problem={problem} />
              <hr className="border-divider" />
              <TestcaseList
                testcases={problem.testcases}
                maxScore={problem.maxScore}
              />
            </div>
          </div>

          <aside
            aria-label="Submit, Rules and My Submissions"
            // Below the 64px top bar, with the page's own 20px gap.
            className="flex min-w-0 flex-col gap-4 @min-[916px]:sticky @min-[916px]:top-21 @min-[916px]:flex-[1_1_340px]"
          >
            <SubmitCard problem={problem} />
            <ProblemRules
              problem={problem}
              lateTime={lateTime}
              className="hidden @min-[916px]:flex"
            />
            <section
              aria-labelledby="h-submissions"
              className="bg-card shadow-card flex flex-col gap-1.5 rounded-xl px-4 py-5 md:p-6"
            >
              <h2
                id="h-submissions"
                className="text-base leading-6 font-medium"
              >
                My Submissions
              </h2>
              <SubmissionRows
                submissions={submissions}
                maxScore={problem.maxScore}
              />
              {submissions.length > 0 && (
                <Link
                  href={`/problems/${problem.id}/submissions`}
                  className="text-primary border-divider focus-visible:ring-ring/50 -mx-2 mt-1 -mb-2 flex min-h-11 items-center justify-center gap-1.5 rounded-lg border-t pt-1 text-sm font-medium focus-visible:ring-3 focus-visible:outline-none"
                >
                  View all submissions
                  <ArrowRightIcon aria-hidden className="size-[15px]" />
                </Link>
              )}
            </section>
          </aside>
        </div>
      </div>
    </main>
  );
}
