import type TestAgent from 'supertest/lib/agent';
import { MINIMAL_CLASSROOM } from './e2e-data.constants';

/** Creates a Classroom as `inputDevice` and returns its id. */
export async function createClassroom(
  inputDevice: TestAgent,
  body: object = MINIMAL_CLASSROOM,
): Promise<number> {
  const { body: actualBody } = (await inputDevice
    .post('/api/classrooms')
    .send(body)
    .expect(201)) as { body: { id: number } };
  return actualBody.id;
}
