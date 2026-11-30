import type TestAgent from 'supertest/lib/agent';
import type { E2eApp } from './interfaces/e2e-app.interface';

/** Runs the whole Google flow on `inputDevice` as `email`. */
export async function signInWithGoogle(
  e2e: E2eApp,
  inputDevice: TestAgent,
  email: string,
  name = 'Test User',
): Promise<void> {
  const code = `code-for-${email}-${Math.random()}`;
  e2e.google.registerCode(code, { email, name });
  const { body } = (await inputDevice.get('/api/auth/google').expect(200)) as {
    body: { url: string };
  };
  const state = new URL(body.url).searchParams.get('state')!;
  await inputDevice
    .get('/api/auth/google/callback')
    .query({ code, state })
    .expect(302);
}
