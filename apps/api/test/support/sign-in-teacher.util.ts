import type TestAgent from 'supertest/lib/agent';
import { PrismaService } from '@/prisma/prisma.service';
import type { E2eApp } from './interfaces/e2e-app.interface';
import { signInStudent } from './sign-in-student.util';
import { signInWithGoogle } from './sign-in-with-google.util';

/**
 * A signed-in Teacher device. Roles only change by hand, so the Role is set
 * through Prisma and the Teacher signs in again to get it into the session.
 */
export async function signInTeacher(
  e2e: E2eApp,
  email: string,
  name?: string,
): Promise<TestAgent> {
  const device = await signInStudent(e2e, email, name);
  await e2e.app
    .get(PrismaService)
    .User.where({ email })
    .update({ role: 'TEACHER' });
  await signInWithGoogle(e2e, device, email, name);
  return device;
}
