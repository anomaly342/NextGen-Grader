import request from 'supertest';
import type TestAgent from 'supertest/lib/agent';
import { PASSWORD } from './e2e-data.constants';
import type { E2eApp } from './interfaces/e2e-app.interface';
import { signInWithGoogle } from './sign-in-with-google.util';

/** A signed-in Student device that finished Credential setup. */
export async function signInStudent(
  e2e: E2eApp,
  email: string,
  name?: string,
): Promise<TestAgent> {
  const device = request.agent(e2e.webHost);
  await signInWithGoogle(e2e, device, email, name);
  await device
    .post('/api/auth/setup')
    .send({
      username: email.split('@')[0].replace(/\W/g, '_').slice(0, 20),
      password: PASSWORD,
    })
    .expect(200);
  return device;
}
