import { Alert, AlertDescription } from '@repo/ui/alert';
import { ChevronRightIcon, LockIcon } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';
import { SectionTabs } from '@/components/section/section-tabs';
import type { StudentClassroom } from '@/lib/student-classroom';

/**
 * The frame of a Student's Section page: the breadcrumb, the Closed notice,
 * and a card with the tab links above the current tab, `children`.
 */
export function SectionPage({
  classroom,
  children,
}: {
  classroom: StudentClassroom;
  /** The current tab's content. */
  children: ReactNode;
}) {
  return (
    <main className="bg-background mx-auto flex w-full max-w-350 flex-1 flex-col gap-4 px-3 pt-3 pb-6 md:p-5">
      <nav aria-label="Breadcrumb" className="px-1">
        <ol className="text-muted-foreground flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm">
          <li className="flex items-center">
            <Link
              href="/classrooms"
              className="text-primary focus-visible:ring-ring/50 -mx-1 -my-3 inline-flex min-h-11 items-center rounded-md px-1 focus-visible:ring-3 focus-visible:outline-none"
            >
              Classrooms
            </Link>
          </li>
          <li aria-hidden className="flex items-center">
            <ChevronRightIcon className="size-3.5" />
          </li>
          <li className="min-w-0 wrap-anywhere">
            {classroom.name} · Section {classroom.sectionNumber}
          </li>
        </ol>
      </nav>

      {classroom.closedAt !== null && (
        <Alert role="status" className="border-input px-4 py-3">
          <LockIcon aria-hidden />
          <AlertDescription className="text-foreground text-pretty">
            This Classroom is closed. You can still read everything here.
          </AlertDescription>
        </Alert>
      )}

      <div className="bg-card flex flex-1 flex-col overflow-hidden rounded-xl shadow-[0_1px_2px_rgb(22_29_43/0.06),0_6px_18px_rgb(22_29_43/0.05)]">
        <SectionTabs
          classroom={{
            id: classroom.id,
            sectionNumber: classroom.sectionNumber,
          }}
        />
        <div className="flex flex-col gap-6 px-4 py-5 md:px-8 md:py-7">
          {children}
        </div>
      </div>
    </main>
  );
}
