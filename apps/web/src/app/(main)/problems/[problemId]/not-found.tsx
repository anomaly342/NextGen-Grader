import { ChevronLeftIcon, SearchXIcon } from 'lucide-react';
import Link from 'next/link';
import { ProblemMessage } from '@/components/problem/problem-message';

/**
 * Shown for a Problem id the API refuses, one that does not exist, and one the
 * Student may not see (another Section's, not opened yet); all look the same.
 */
export default function ProblemNotFound() {
  return (
    <ProblemMessage
      icon={<SearchXIcon />}
      title="Problem not found"
      action={
        <Link
          href="/classrooms"
          className="text-primary focus-visible:ring-ring/50 mt-1 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-[15px] font-medium focus-visible:ring-3 focus-visible:outline-none"
        >
          <ChevronLeftIcon aria-hidden className="size-4" />
          Go to Classrooms
        </Link>
      }
    >
      Check the link, or find the Problem from your Classrooms.
    </ProblemMessage>
  );
}
