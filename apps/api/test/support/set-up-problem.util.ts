import { TestcaseVisibility, type ModelRow } from '@repo/prisma';
import type TestAgent from 'supertest/lib/agent';
import type { SectionDto } from '@/classrooms/sections/dto';
import { PrismaService } from '@/prisma/prisma.service';
import { assignProblem } from './assign-problem.util';
import type { E2eApp } from './interfaces';
import { setUpClassroom } from './set-up-classroom.util';
import { storeText } from './store-text.util';

/**
 * A Student in Section 1 with "A + B" (100 points) assigned: a Sample test
 * case (weight 1) and two Hidden ones (weights 1 and 2, the last with its own
 * limits).
 */
export async function setUpProblem(
  e2e: E2eApp,
  changes: Partial<ModelRow<'SectionProblem'>> = {},
  sampleInput = '1 2\n',
): Promise<{
  teacher: TestAgent;
  student: TestAgent;
  studentId: number;
  classroomId: number;
  sections: SectionDto[];
  problemId: number;
}> {
  const prismaService = e2e.app.get(PrismaService);
  const { teacher, classroomId, sections, student, studentId } =
    await setUpClassroom(e2e);
  const { id: problemId } = await prismaService.Problem.create({
    classroomId,
    title: 'A + B',
    statement: 'Print a + b.',
  });
  const inputDigest = await storeText(e2e, sampleInput);
  const outputDigest = await storeText(e2e, '3\n');
  for (const testcase of [
    { position: 1, visibility: TestcaseVisibility.SAMPLE, weight: 1 },
    { position: 2, weight: 1 },
    { position: 3, weight: 2, timeLimitMs: 3000, memoryLimitMb: 512 },
  ]) {
    await prismaService.Testcase.create({
      ...testcase,
      problemId,
      inputDigest,
      outputDigest,
    });
  }
  await assignProblem(e2e, classroomId, sections[0], problemId, changes);
  return { teacher, student, studentId, classroomId, sections, problemId };
}
