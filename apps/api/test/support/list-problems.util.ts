import type TestAgent from 'supertest/lib/agent';
import type { ProblemsDto } from '@/problems/dto';

/** The answer of GET …/sections/:sectionNumber/problems, the Problems tab, for `inputDevice`, which must be 200. */
export async function listProblems(
  inputDevice: TestAgent,
  classroomId: number,
  sectionNumber = 1,
): Promise<ProblemsDto> {
  const { body } = (await inputDevice
    .get(`/api/classrooms/${classroomId}/sections/${sectionNumber}/problems`)
    .expect(200)) as { body: ProblemsDto };
  return body;
}
