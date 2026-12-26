import type { ModelRow } from '@repo/prisma';
import type { StudentAssignment } from '@/problems/interfaces';

/** A User's own Submission, with its Problem's assignment to the Section they are in now. */
export interface OwnSubmission {
  readonly submission: Pick<
    ModelRow<'Submission'>,
    | 'id'
    | 'status'
    | 'createdAt'
    | 'rawScore'
    | 'compilerMessage'
    | 'problemId'
    | 'sourceDigest'
  >;
  readonly assignment: StudentAssignment;
}
