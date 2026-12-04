import { redirect } from 'next/navigation';
import { Suspense, type ReactNode } from 'react';
import { PageLoading } from '@/components/common/page-loading';
import { SectionPage } from '@/components/section/section-page';
import { getSectionPath } from '@/lib/section-path';
import { getStudentClassroom } from '@/lib/student-classroom';

/** The Section route's params, as URL text. */
type SectionParams = Promise<{ classroomId: string; sectionNumber: string }>;

/**
 * `/classrooms/<id>/sections/<n>/…`: the frame around every tab. Each tab's
 * page loads its own content.
 */
export default function SectionLayout({
  params,
  children,
}: {
  params: SectionParams;
  /** The current tab's page. */
  children: ReactNode;
}) {
  return (
    <Suspense fallback={<PageLoading />}>
      <SectionFrame params={params}>{children}</SectionFrame>
    </Suspense>
  );
}

/**
 * The frame for the Classroom in `params`. The proxy already sent the Student
 * to their own Section; the check here only covers a request it let through
 * after a failure.
 */
async function SectionFrame({
  params,
  children,
}: {
  params: SectionParams;
  children: ReactNode;
}) {
  const { classroomId, sectionNumber } = await params;
  const classroom = await getStudentClassroom(classroomId);
  if (sectionNumber !== String(classroom.sectionNumber)) {
    redirect(getSectionPath(classroom, 'overview'));
  }
  return <SectionPage classroom={classroom}>{children}</SectionPage>;
}
