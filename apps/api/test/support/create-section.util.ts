import type TestAgent from 'supertest/lib/agent';
import type { SectionDto } from '@/classrooms/sections/dto/section.dto';

/** Creates a Section as `inputDevice` and returns it. */
export async function createSection(
  inputDevice: TestAgent,
  classroomId: number,
): Promise<SectionDto> {
  const { body } = (await inputDevice
    .post(`/api/classrooms/${classroomId}/sections`)
    .expect(201)) as { body: SectionDto };
  return body;
}
