import type { ModelRow } from '@repo/prisma';
import { PrismaService } from '@/prisma/prisma.service';
import type { E2eApp } from './interfaces';
import { storeText } from './store-text.util';

/** A Problem in the Classroom's pool with one Hidden test case per entry of `weights`. */
export async function createProblem(
  e2e: E2eApp,
  classroomId: number,
  title: string,
  maxScore = 100,
  weights: readonly number[] = [1, 1],
): Promise<ModelRow<'Problem'>> {
  const prismaService = e2e.app.get(PrismaService);
  const problem = await prismaService.Problem.create({
    classroomId,
    title,
    statement: 'Solve it.',
    maxScore,
  });
  const digest = await storeText(e2e, '1\n');
  for (const [i, weight] of weights.entries()) {
    await prismaService.Testcase.create({
      problemId: problem.id,
      position: i + 1,
      weight,
      inputDigest: digest,
      outputDigest: digest,
    });
  }
  return problem;
}
