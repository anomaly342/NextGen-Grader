import { SubmissionStatus } from '@repo/prisma/enums';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import type { Socket } from 'socket.io-client';
import type { Submission } from '../submission/submission.ts';
import {
  addResult,
  SUBMISSION_EVENT,
  type SubmissionResultEvent,
  type SubmissionStatusEvent,
} from '../submission/submission-events.ts';
import { useSocket } from './use-socket.ts';

/** The Query key of one Submission. */
export function getSubmissionQueryKey(
  submissionId: Submission['id'],
): readonly unknown[] {
  return ['submission', submissionId];
}

/**
 * Keeps the Submission in the Query cache up to date while it is judged. Each
 * Result goes straight in; a new status refetches it, because the score,
 * message and limits come only from the API.
 */
export function useSubmissionEvents(submissionId: Submission['id']): void {
  const queryClient = useQueryClient();

  const refetch = useCallback((): void => {
    void queryClient.invalidateQueries({
      queryKey: getSubmissionQueryKey(submissionId),
    });
  }, [queryClient, submissionId]);

  const subscribe = useCallback(
    (socket: Socket): void => {
      const queryKey = getSubmissionQueryKey(submissionId);
      /** Changes the cached Submission, and refetches it when an answer on its way may be older. */
      const change = (update: (submission: Submission) => Submission): void => {
        queryClient.setQueryData<Submission>(
          queryKey,
          (submission) => submission && update(submission),
        );
        if (queryClient.isFetching({ queryKey })) refetch();
      };

      socket.on(SUBMISSION_EVENT.STATUS, (event: SubmissionStatusEvent) => {
        if (event.submissionId !== submissionId) return;
        const { status } = event;
        if (status !== SubmissionStatus.JUDGING) {
          refetch();
          return;
        }
        change((submission) => ({
          ...submission,
          status,
          hasHealthyWorker: true,
        }));
      });
      socket.on(SUBMISSION_EVENT.RESULT, (event: SubmissionResultEvent) => {
        if (event.submissionId !== submissionId) return;
        change((submission) => addResult(submission, event));
      });
    },
    [queryClient, submissionId, refetch],
  );

  useSocket(subscribe, refetch);
}
