import { ChevronLeftIcon, SearchXIcon } from 'lucide-react';
import Link from 'next/link';
import { SubmissionMessage } from '@/components/submission/submission-message';

/**
 * Shown for a Submission id the API refuses, one that does not exist, someone
 * else's, and one whose Problem the Student may not see; all look the same.
 */
export default function SubmissionNotFound() {
  return (
    <SubmissionMessage
      icon={<SearchXIcon />}
      title="Submission not found"
      action={
        <Link
          href="/classrooms"
          className="text-primary focus-visible:ring-ring/50 mt-0.5 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-sm font-medium underline-offset-3 hover:underline focus-visible:ring-3 focus-visible:outline-none"
        >
          <ChevronLeftIcon aria-hidden className="size-4" />
          Go to Classrooms
        </Link>
      }
    >
      Check the link, or find it from your Classrooms.
    </SubmissionMessage>
  );
}
