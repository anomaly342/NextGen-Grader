import {
  getPageHref,
  getPageToMoveTo,
  parsePageNumber,
} from '@repo/lib/url/page-number';
import type { Metadata } from 'next';
import { redirect, RedirectType } from 'next/navigation';
import { SectionPeople } from '@/components/section/people/section-people';
import { getSectionPath } from '@/lib/section-path';
import {
  getStudentClassmates,
  getStudentClassroom,
  getStudentTeachers,
} from '@/lib/student-classroom';

export const metadata: Metadata = { title: 'People · NextGen Grader' };

/**
 * `/classrooms/<id>/sections/<n>/people`: who runs the Classroom, who teaches
 * the Section, and the Student's classmates (20 per page, `?page=`).
 */
export default async function SectionPeoplePage({
  params,
  searchParams,
}: {
  params: Promise<{ classroomId: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const [{ classroomId }, { page }] = await Promise.all([params, searchParams]);
  const [classroom, teachers] = await Promise.all([
    getStudentClassroom(classroomId),
    getStudentTeachers(classroomId),
  ]);
  // Always use the Student's own Section number from the API's Classroom answer, never the URL.
  const classmates = await getStudentClassmates(
    classroom.id,
    classroom.sectionNumber,
    parsePageNumber(page),
  );
  const basePath = getSectionPath(classroom, 'people');
  const pageToMoveTo = getPageToMoveTo(classmates);
  if (pageToMoveTo !== null) {
    redirect(getPageHref(basePath, pageToMoveTo), RedirectType.replace);
  }
  return (
    <SectionPeople
      teachers={teachers}
      classmates={classmates}
      basePath={basePath}
    />
  );
}
