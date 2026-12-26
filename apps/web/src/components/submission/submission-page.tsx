import { getLanguageLabel } from '@repo/lib/classroom/labels';
import { formatDateTime } from '@repo/lib/date/date-time';
import type { Submission } from '@repo/lib/submission/submission';
import Link from 'next/link';
import { PageBreadcrumb } from '@/components/common/page-breadcrumb';
import { SourceCard } from '@/components/submission/source-card';
import { SubmissionResults } from '@/components/submission/submission-results';
import { getSectionPath } from '@/lib/section-path';

/**
 * The Submission page: the result and test cases on the left, live while it
 * is judged; the uploaded code on the right, or below where the two columns
 * do not fit (under 976px, measured on the page and not the window, because
 * the sidebar opens and closes).
 */
export function SubmissionPage({
  submission,
  source,
}: {
  submission: Submission;
  source: string;
}) {
  const { id, createdAt, problem, classroom } = submission;
  const problemPath = `/problems/${problem.id}`;
  return (
    <main className="mx-auto w-full max-w-350 flex-1 px-3 pt-3 pb-6 md:p-5">
      <div className="@container flex flex-col gap-4">
        <PageBreadcrumb
          items={[
            { label: 'Classrooms', href: '/classrooms' },
            {
              label: classroom.name,
              href: getSectionPath(classroom, 'overview'),
            },
            { label: 'Problems', href: getSectionPath(classroom, 'problems') },
            { label: problem.title, href: problemPath },
            { label: `Submission #${id}` },
          ]}
        />

        <header className="flex flex-wrap items-baseline gap-x-4 gap-y-0.5 px-1">
          <h1 className="text-2xl leading-tight font-medium tracking-[-0.01em] wrap-anywhere md:text-[28px]">
            <Link
              href={problemPath}
              className="focus-visible:ring-ring/50 rounded-md underline-offset-3 hover:underline focus-visible:ring-3 focus-visible:outline-none"
            >
              {problem.title}
            </Link>
          </h1>
          <span className="text-muted-foreground inline-flex gap-3.5 text-sm whitespace-nowrap">
            <span className="text-foreground font-medium">
              Submission #{id}
            </span>
            <time dateTime={createdAt}>{formatDateTime(createdAt)}</time>
            <span>{getLanguageLabel(classroom.language)}</span>
          </span>
        </header>

        <div className="flex flex-col gap-4 @min-[976px]:flex-row @min-[976px]:items-start">
          <div className="flex min-w-0 flex-col gap-4 @min-[976px]:flex-[1_1_600px]">
            <SubmissionResults key={id} initialSubmission={submission} />
          </div>
          {/* Below the 64px top bar, with the page's own 20px gap. */}
          <div className="min-w-0 @min-[976px]:sticky @min-[976px]:top-21 @min-[976px]:flex-[1_1_360px]">
            <SourceCard
              submissionId={id}
              source={source}
              language={classroom.language}
            />
          </div>
        </div>
      </div>
    </main>
  );
}
