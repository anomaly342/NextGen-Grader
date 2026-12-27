import type { ReactNode } from 'react';
import { PageBreadcrumb } from '@/components/common/page-breadcrumb';
import type { Crumb } from '@/lib/breadcrumb';
import { getSectionPath } from '@/lib/section-path';
import { findStudentClassroom } from '@/lib/student-classroom';

type SectionParams = Promise<{ classroomId: string }>;

/** The breadcrumb of every Section tab: a layout, so a tab click leaves it as it is. */
export default function SectionBreadcrumb({
  params,
  children,
}: {
  params: SectionParams;
  /** Empty for every tab; Next needs it rendered to check the route. */
  children: ReactNode;
}) {
  return (
    <>
      <PageBreadcrumb items={getCrumbs(params)} parentCount={1} />
      {children}
    </>
  );
}

/** Classrooms › the Classroom. */
async function getCrumbs(
  params: SectionParams,
): Promise<readonly Crumb[] | null> {
  const { classroomId } = await params;
  const classroom = await findStudentClassroom(classroomId);
  if (!classroom) return null;
  return [
    { label: 'Classrooms', href: '/classrooms' },
    { label: classroom.name, href: getSectionPath(classroom, 'overview') },
  ];
}
