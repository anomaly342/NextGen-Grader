import { Alert, AlertDescription } from '@repo/ui/alert';
import { LockIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import { PageBreadcrumb } from '@/components/common/page-breadcrumb';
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
      <PageBreadcrumb
        items={[
          { label: 'Classrooms', href: '/classrooms' },
          { label: `${classroom.name} · Section ${classroom.sectionNumber}` },
        ]}
      />

      {classroom.closedAt !== null && (
        <Alert role="status" className="border-input px-4 py-3">
          <LockIcon aria-hidden />
          <AlertDescription className="text-foreground text-pretty">
            This Classroom is closed. You can still read everything here.
          </AlertDescription>
        </Alert>
      )}

      <div className="bg-card shadow-card flex flex-1 flex-col overflow-hidden rounded-xl">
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
