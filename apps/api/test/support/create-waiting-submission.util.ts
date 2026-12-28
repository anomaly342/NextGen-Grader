import { SubmissionStatus } from '@repo/prisma';
import { PrismaService } from '@/prisma/prisma.service';
import { createSubmission } from './create-submission.util';
import type { E2eApp } from './interfaces';

/** A new User's QUEUED Submission, which has no job; returns its id. */
export async function createWaitingSubmission(
  e2e: E2eApp,
  name: string,
  problemId: number,
): Promise<number> {
  const user = await e2e.app.get(PrismaService).User.create({
    email: `${name}@example.com`,
    name,
    googleId: name,
    avatarUrl: 'https://example.com/avatar.png',
  });
  return createSubmission(e2e, user.id, problemId, {
    createdAt: e2e.clock.now(),
    status: SubmissionStatus.QUEUED,
    rawScore: null,
  });
}
