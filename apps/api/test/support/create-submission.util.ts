import { SubmissionStatus, type ModelRow, type Verdict } from '@repo/prisma';
import { PrismaService } from '@/prisma/prisma.service';
import type { E2eApp } from './interfaces';
import { storeText } from './store-text.util';

/**
 * A Submission written as the judge leaves it: `verdicts` are the test cases'
 * Results in order (none by default). Returns its id.
 */
export async function createSubmission(
  e2e: E2eApp,
  userId: number,
  problemId: number,
  {
    createdAt,
    status = SubmissionStatus.DONE,
    verdicts = [],
  }: {
    createdAt: Date;
    status?: SubmissionStatus;
    verdicts?: readonly Verdict[];
  },
): Promise<ModelRow<'Submission'>['id']> {
  const prismaService = e2e.app.get(PrismaService);
  const sourceDigest = await storeText(e2e, `// ${createdAt.toISOString()}\n`);
  const submission = await prismaService.Submission.create({
    userId,
    problemId,
    sourceDigest,
    status,
    createdAt,
  });
  const testcases = await prismaService.Testcase.where({ problemId })
    .orderBy((testcase) => testcase.position.asc())
    .all();
  for (const [i, verdict] of verdicts.entries()) {
    await prismaService.Result.create({
      submissionId: submission.id,
      testcaseId: testcases[i].id,
      verdict,
      timeMs: 10,
      memoryKb: 1024,
    });
  }
  return submission.id;
}
