import type TestAgent from 'supertest/lib/agent';

/** Uploads a C++ source file to the Problem as `student` and returns the new Submission's id. */
export async function uploadSource(
  student: TestAgent,
  problemId: number,
): Promise<number> {
  const { body } = (await student
    .post(`/api/problems/${problemId}/submissions`)
    .attach('file', Buffer.from('int main() {}\n'), 'main.cpp')
    .expect(201)) as { body: { id: number } };
  return body.id;
}
