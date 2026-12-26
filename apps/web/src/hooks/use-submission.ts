'use client';

import { apiRequest } from '@repo/lib/api/browser-client';
import type { Submission } from '@repo/lib/submission/submission';
import { IN_PROGRESS_STATUSES } from '@repo/lib/submission/submission-progress';
import {
  getSubmissionQueryKey,
  useSubmissionEvents,
} from '@repo/lib/hooks/use-submission-events';
import { useQuery } from '@tanstack/react-query';

/** How often to refetch while judging, in case the socket cannot connect; it also finds out that a judge stopped or came back, which no event says. */
const REFETCH_INTERVAL_MS = 30_000;

/**
 * One of the Student's own Submissions (`GET /submissions/:id`), live while it
 * is judged. `initialSubmission` is the one the page was rendered with: it
 * shows at once and is then refetched. `isInProgress`: still to be judged.
 */
export function useSubmission(initialSubmission: Submission) {
  const { id } = initialSubmission;
  const { data } = useQuery({
    queryKey: getSubmissionQueryKey(id),
    queryFn: ({ signal }) =>
      apiRequest<Submission>(`/submissions/${id}`, { signal }),
    initialData: initialSubmission,
    refetchInterval: ({ state: { data: submission } }) =>
      submission !== undefined &&
      IN_PROGRESS_STATUSES.includes(submission.status) &&
      REFETCH_INTERVAL_MS,
  });
  useSubmissionEvents(id);
  return { data, isInProgress: IN_PROGRESS_STATUSES.includes(data.status) };
}
