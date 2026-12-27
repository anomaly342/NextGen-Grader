import { ArrowLeftIcon } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { HideBreadcrumb } from '@/components/common/hide-breadcrumb';

export const metadata: Metadata = {
  title: 'Classroom not found · NextGen Grader',
};

/**
 * Shown for a Classroom id the API refuses, a Classroom that does not exist
 * or one the Student has no Enrollment in; the three look the same.
 */
export default function ClassroomNotFound() {
  return (
    <main className="bg-background flex flex-1 flex-col items-center justify-center gap-1 px-4 py-12 text-center">
      <HideBreadcrumb />
      <h1 className="mt-2 text-2xl leading-tight font-semibold tracking-[-0.01em] md:text-[28px]">
        Classroom not found
      </h1>
      <p className="text-muted-foreground">
        It may have been removed, or the link may be wrong.
      </p>
      <Link
        href="/classrooms"
        className="text-primary focus-visible:ring-ring/50 mt-1.5 inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 text-[15px] font-medium focus-visible:ring-3 focus-visible:outline-none"
      >
        <ArrowLeftIcon aria-hidden className="size-4" />
        Go to Classrooms
      </Link>
    </main>
  );
}
