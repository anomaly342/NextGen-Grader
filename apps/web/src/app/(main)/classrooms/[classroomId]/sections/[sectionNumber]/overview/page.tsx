import type { Metadata } from 'next';
import { SectionOverview } from '@/components/section/overview/section-overview';
import { getStudentClassroom } from '@/lib/student-classroom';

export const metadata: Metadata = { title: 'Section · NextGen Grader' };

/**
 * `/classrooms/<id>/sections/<n>/overview`: what the Classroom is. On a full
 * page load it shares the Section layout's request.
 */
export default async function SectionOverviewPage({
  params,
}: {
  params: Promise<{ classroomId: string }>;
}) {
  const { classroomId } = await params;
  const classroom = await getStudentClassroom(classroomId);
  return <SectionOverview classroom={classroom} />;
}
