import type { Metadata } from 'next';
import { SectionGrades } from '@/components/section/grades/section-grades';
import { getStudentClassroom, getStudentGrades } from '@/lib/student-classroom';

export const metadata: Metadata = { title: 'Grades · NextGen Grader' };

/**
 * `/classrooms/<id>/sections/<n>/grades`: what the Student's Best scores add
 * up to under the Classroom's grading mode, with the opened assignments behind it.
 */
export default async function GradesPage({
  params,
}: {
  params: Promise<{ classroomId: string }>;
}) {
  const { classroomId } = await params;
  const classroom = await getStudentClassroom(classroomId);
  // Always use the Student's own Section number from the API's Classroom answer, never the URL.
  const grades = await getStudentGrades(classroom.id, classroom.sectionNumber);
  return <SectionGrades grades={grades} />;
}
