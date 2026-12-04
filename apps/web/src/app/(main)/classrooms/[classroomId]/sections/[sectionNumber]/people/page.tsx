import type { Metadata } from 'next';
import { SectionPeople } from '@/components/section/section-people';
import { getStudentTeachers } from '@/lib/student-classroom';

export const metadata: Metadata = { title: 'People · NextGen Grader' };

/** `/classrooms/<id>/sections/<n>/people`: who runs the Classroom and who teaches the Section. */
export default async function SectionPeoplePage({
  params,
}: {
  params: Promise<{ classroomId: string }>;
}) {
  const { classroomId } = await params;
  const teachers = await getStudentTeachers(classroomId);
  return <SectionPeople teachers={teachers} />;
}
