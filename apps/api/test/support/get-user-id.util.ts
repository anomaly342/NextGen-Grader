import type TestAgent from 'supertest/lib/agent';

/** The User id behind a signed-in device. */
export async function getUserId(inputDevice: TestAgent): Promise<number> {
  const { body: user } = (await inputDevice
    .get('/api/auth/me')
    .expect(200)) as { body: { id: number } };
  return user.id;
}
