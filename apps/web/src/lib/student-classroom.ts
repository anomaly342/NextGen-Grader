import type { Grades } from '@repo/lib/classroom/grades';
import type { PageOfList } from '@repo/lib/url/page-number';
import { parsePathId } from '@repo/lib/url/parse-path-id';
import type { ModelRow } from '@repo/prisma';
import { cacheLife } from 'next/cache';
import { headers } from 'next/headers';
import { notFound } from 'next/navigation';
import type { Problems } from '@/lib/problems';
import { ServerClient } from '@/lib/server-client';

/**
 * What a Student reads on their Section page, for its server components.
 * Server-only: never import it from a client component (its types are fine).
 */

/** How many classmates one page of the People tab holds. */
const CLASSMATES_PAGE_SIZE = 20;

/** A Classroom as an enrolled Student sees it (`GET /classrooms/:id`). */
export type StudentClassroom = Pick<
  ModelRow<'Classroom'>,
  | 'id'
  | 'courseCode'
  | 'name'
  | 'description'
  | 'academicYear'
  | 'semester'
  | 'language'
> & {
  /** ISO UTC; null = open. */
  readonly closedAt: string | null;
  /** The Student's own Section. */
  readonly sectionNumber: ModelRow<'Section'>['number'];
};

/** A teacher or classmate on the People tab: photo and Display name only. */
export type SectionPerson = Pick<ModelRow<'User'>, 'name' | 'avatarUrl'>;

/** Who runs the Classroom and who teaches the Student's Section (`GET /classrooms/:id/teachers`). */
export interface StudentTeachers {
  readonly classroomTeachers: readonly SectionPerson[];
  /** May be empty. */
  readonly sectionTeachers: readonly SectionPerson[];
}

/** One page of a Student's own Section's classmates (`GET /classrooms/:id/sections/:n/students`). */
export interface ClassmatesPage extends PageOfList {
  readonly items: readonly SectionPerson[];
}

/**
 * The Classroom whose id is `classroomId` (the URL's text), as the signed-in
 * Student sees it. Shows the not-found page when the id is not one the API
 * accepts or the API answers 404 `CLASSROOM_NOT_FOUND`. One request per page
 * request: the Section layout and its tabs share it (see
 * `fetchStudentClassroom`).
 */
export async function getStudentClassroom(
  classroomId: string,
): Promise<StudentClassroom> {
  const id = parsePathId(classroomId);
  if (id === null) notFound();
  const classroom = await fetchStudentClassroom(id);
  if (!classroom) notFound();
  return classroom;
}

/**
 * `getStudentClassroom` for the breadcrumb: null for any failure, which the
 * page itself reports.
 */
export async function findStudentClassroom(
  classroomId: string,
): Promise<StudentClassroom | null> {
  const id = parsePathId(classroomId);
  return id === null ? null : fetchStudentClassroom(id).catch(() => null);
}

/**
 * `GET /classrooms/:id`, once per page request. `React.cache` would not be
 * enough: with `partialPrefetching`, Next renders the page a second time
 * after the response render (a runtime prerender for the client's prefetch
 * cache), and only `'use cache'` results carry over to it. A private cache is
 * not kept on the server across requests; `stale: Infinity` keeps it from
 * shortening the page's client cache time.
 */
async function fetchStudentClassroom(
  id: ModelRow<'Classroom'>['id'],
): Promise<StudentClassroom | null> {
  'use cache: private';
  cacheLife({ stale: Infinity });
  const cookie = (await headers()).get('cookie');
  return new ServerClient(cookie).getClassroom(id);
}

/**
 * The teachers of the Classroom whose id is `classroomId` (the URL's text),
 * as the signed-in Student sees them. Shows the not-found page as
 * `getStudentClassroom` does.
 */
export async function getStudentTeachers(
  classroomId: string,
): Promise<StudentTeachers> {
  const id = parsePathId(classroomId);
  if (id === null) notFound();
  const cookie = (await headers()).get('cookie');
  const teachers = await new ServerClient(cookie).getTeachers(id);
  if (!teachers) notFound();
  return teachers;
}

/**
 * The signed-in Student's opened Problems in `sectionNumber` (always from the
 * API's Classroom answer, never from the URL). Shows the not-found page when
 * the API answers 404 `CLASSROOM_NOT_FOUND`.
 */
export async function getStudentProblems(
  classroomId: ModelRow<'Classroom'>['id'],
  sectionNumber: ModelRow<'Section'>['number'],
): Promise<Problems> {
  const cookie = (await headers()).get('cookie');
  const problems = await new ServerClient(cookie).getProblems(
    classroomId,
    sectionNumber,
  );
  if (!problems) notFound();
  return problems;
}

/**
 * The signed-in Student's grades in `sectionNumber` (always from the API's
 * Classroom answer, never from the URL). Shows the not-found page when the API
 * answers 404 `CLASSROOM_NOT_FOUND`.
 */
export async function getStudentGrades(
  classroomId: ModelRow<'Classroom'>['id'],
  sectionNumber: ModelRow<'Section'>['number'],
): Promise<Grades> {
  const cookie = (await headers()).get('cookie');
  const grades = await new ServerClient(cookie).getGrades(
    classroomId,
    sectionNumber,
  );
  if (!grades) notFound();
  return grades;
}

/**
 * One page of the signed-in Student's classmates in `sectionNumber` (always
 * from the API's Classroom answer, never from the URL). Shows the not-found
 * page when the API answers 404 `CLASSROOM_NOT_FOUND`.
 */
export async function getStudentClassmates(
  classroomId: ModelRow<'Classroom'>['id'],
  sectionNumber: ModelRow<'Section'>['number'],
  page: number,
): Promise<ClassmatesPage> {
  const cookie = (await headers()).get('cookie');
  const classmates = await new ServerClient(cookie).getClassmates(
    classroomId,
    sectionNumber,
    page,
    CLASSMATES_PAGE_SIZE,
  );
  if (!classmates) notFound();
  return classmates;
}
