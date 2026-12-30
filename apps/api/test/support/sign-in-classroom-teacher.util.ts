import type TestAgent from 'supertest/lib/agent';
import { PrismaService } from '@/prisma/prisma.service';
import { getUserId } from './get-user-id.util';
import type { E2eApp } from './interfaces';
import { signInTeacher } from './sign-in-teacher.util';

/** A signed-in Teacher device added to the Classroom through Prisma as a ClassroomTeacher who is not the owner. */
export async function signInClassroomTeacher(
  e2e: E2eApp,
  email: string,
  classroomId: number,
  name?: string,
): Promise<TestAgent> {
  const device = await signInTeacher(e2e, email, name);
  const userId = await getUserId(device);
  await e2e.app
    .get(PrismaService)
    .ClassroomTeacher.create({ classroomId, userId });
  return device;
}
