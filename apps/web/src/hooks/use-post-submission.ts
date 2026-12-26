'use client';

import { ApiError } from '@repo/lib/api/api-error';
import { apiRequest } from '@repo/lib/api/browser-client';
import type { ModelRow } from '@repo/prisma';
import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';

/**
 * Submit a source file to a Problem. `postSubmission(file)` sends it to
 * `POST /problems/:id/submissions` and, on success, opens the new
 * Submission's page. `isBusy` stays true while sending and after success until
 * that page opens. After a failure, `isError` is true and `error` is its code
 * (null when it has none); `isFileUnreadable` means the browser could not read
 * the file, as when it was edited, moved or deleted after it was chosen.
 */
export function usePostSubmission(problemId: ModelRow<'Problem'>['id']) {
  const router = useRouter();
  const { mutate, isPending, isSuccess, isError, error, reset } = useMutation<
    Pick<ModelRow<'Submission'>, 'id'>,
    Error,
    File
  >({
    mutationFn: async (file) => {
      // Throws a DOMException on a file changed since it was chosen, which `fetch` reports as a network error.
      await file.slice(0, 1).arrayBuffer();
      const body = new FormData();
      body.set('file', file);
      return apiRequest(`/problems/${problemId}/submissions`, {
        method: 'POST',
        body,
      });
    },
    onSuccess: ({ id }) => {
      // A Student who went to another page while it was sending stays there.
      if (window.location.pathname === `/problems/${problemId}`) {
        router.push(`/submissions/${id}`);
      }
      // The visited pages kept in the browser do not list the new Submission yet.
      router.refresh();
    },
  });

  return {
    postSubmission: mutate,
    isBusy: isPending || isSuccess,
    isError,
    error: error instanceof ApiError ? error.code : null,
    isFileUnreadable: error instanceof DOMException,
    reset,
  };
}
