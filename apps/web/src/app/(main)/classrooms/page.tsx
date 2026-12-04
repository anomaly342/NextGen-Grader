import type { Metadata } from 'next';
import { Suspense } from 'react';
import { ClassroomGridSkeleton } from '@/components/classrooms/classroom-grid-skeleton';
import { Classrooms } from '@/components/classrooms/classrooms';

export const metadata: Metadata = { title: 'Classrooms · NextGen Grader' };

/** `/classrooms`: My Classrooms. The browser owns the list; the proxy sends a Teacher to `/account`. */
export default function ClassroomsPage() {
  return (
    <main className="bg-background mx-auto flex w-full max-w-350 flex-1 flex-col px-3 pt-3 pb-6 md:p-5">
      <div className="bg-card flex flex-col gap-6 rounded-xl px-4 py-5 shadow-[0_1px_2px_rgb(22_29_43/0.06),0_6px_18px_rgb(22_29_43/0.05)] md:px-8 md:py-7">
        <Suspense
          fallback={
            <>
              <h1 className="text-2xl leading-tight font-semibold tracking-[-0.01em] md:text-[28px]">
                Classrooms
              </h1>
              <ClassroomGridSkeleton />
            </>
          }
        >
          <Classrooms />
        </Suspense>
      </div>
    </main>
  );
}
