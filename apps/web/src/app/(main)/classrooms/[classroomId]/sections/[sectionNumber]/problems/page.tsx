import type { Metadata } from 'next';
import { ProblemList } from '@/components/section/problems/problem-list';
import {
  getStudentClassroom,
  getStudentProblems,
} from '@/lib/student-classroom';

export const metadata: Metadata = { title: 'Problems · NextGen Grader' };

/**
 * `/classrooms/<id>/sections/<n>/problems`: the Section's opened Problems in
 * Mandatory and Optional groups, with the Student's scores (`?order=due` for
 * late time soonest first).
 */
export default async function ProblemsPage({
  params,
}: {
  params: Promise<{ classroomId: string }>;
}) {
  const { classroomId } = await params;
  const classroom = await getStudentClassroom(classroomId);
  // Always use the Student's own Section number from the API's Classroom answer, never the URL.
  const problems = await getStudentProblems(
    classroom.id,
    classroom.sectionNumber,
  );
  return <ProblemList problems={problems} />;
}
